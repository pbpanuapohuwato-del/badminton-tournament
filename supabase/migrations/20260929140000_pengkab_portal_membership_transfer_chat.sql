-- Fase 2: Website Resmi & Portal Pengkab PBSI Pohuwato (Database Bersama)
-- Mencakup:
-- 1. Pengaturan & Identitas Pengkab PBSI Pohuwato (pengkab_settings)
-- 2. Struktur Pengurus Pengkab PBSI Pohuwato (pengkab_officials)
-- 3. Pengumuman & Berita Resmi Pengkab (pengkab_announcements)
-- 4. Struktur Pengurus Tambahan per PB (club_officials)
-- 5. View Publik Direktori Atlet per PB (public_club_athletes — aman tanpa NIK/KTP)
-- 6. Sinkronisasi/Klaim Profil Atlet (ID PBSI & NIK) + Permohonan Keanggotaan PB (athlete_membership_requests)
-- 7. Permohonan Mutasi PB Berjenjang: PB Tujuan -> PB Asal -> Validasi Pengkab (athlete_transfer_requests)
-- 8. Ruang Obrolan Komunitas ala WhatsApp Grup + Supabase Realtime (chat_rooms, chat_messages)
-- 9. Storage Bucket portal-media

-- =====================================================================
-- 1. PENGATURAN PENGKAB PBSI POHUWATO
-- =====================================================================
create table if not exists public.pengkab_settings (
  id integer primary key default 1 check (id = 1),
  org_name text not null default 'Pengurus Kabupaten PBSI Pohuwato',
  short_name text not null default 'Pengkab PBSI Pohuwato',
  tagline text not null default 'Bersama Membangun Prestasi Bulutangkis Kabupaten Pohuwato',
  logo_url text,
  period text not null default 'Masa Bakti 2024 – 2028',
  vision text not null default 'Mewujudkan Pengkab PBSI Pohuwato yang profesional, transparan, dan berprestasi di tingkat provinsi maupun nasional.',
  mission text not null default '1. Membina dan mendata seluruh Persatuan Bulutangkis (PB) serta atlet se-Kabupaten Pohuwato secara terpadu.\n2. Menyelenggarakan turnamen bulutangkis yang terstandar, adil, dan berkesinambungan.\n3. Meningkatkan kualitas pelatih, wasit, dan tata kelola organisasi bulutangkis daerah.',
  about text not null default 'Portal resmi Pengurus Kabupaten Persatuan Bulutangkis Seluruh Indonesia (Pengkab PBSI) Kabupaten Pohuwato sebagai pusat informasi organisasi, pendataan PB & atlet resmi, layanan mutasi, serta integrasi sistem turnamen.',
  address text default 'Kabupaten Pohuwato, Provinsi Gorontalo',
  email text,
  whatsapp text,
  instagram_url text,
  facebook_url text,
  tournament_app_url text not null default 'https://turnamen-pbsipohuwato.vercel.app',
  updated_at timestamptz not null default now()
);

insert into public.pengkab_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.pengkab_settings enable row level security;

drop policy if exists pengkab_settings_public_read on public.pengkab_settings;
create policy pengkab_settings_public_read on public.pengkab_settings
  for select using (true);

drop policy if exists pengkab_settings_super_admin_write on public.pengkab_settings;
create policy pengkab_settings_super_admin_write on public.pengkab_settings
  for all using (public.is_super_admin())
  with check (public.is_super_admin());

-- =====================================================================
-- 2. STRUKTUR PENGURUS PENGKAB PBSI POHUWATO
-- =====================================================================
create table if not exists public.pengkab_officials (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  position_title text not null,
  division text not null default 'Pengurus Inti',
  period text not null default '2024–2028',
  photo_url text,
  phone text,
  bio text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pengkab_officials_order
  on public.pengkab_officials (is_active, sort_order, full_name);

alter table public.pengkab_officials enable row level security;

drop policy if exists pengkab_officials_public_read on public.pengkab_officials;
create policy pengkab_officials_public_read on public.pengkab_officials
  for select using (true);

drop policy if exists pengkab_officials_super_admin_write on public.pengkab_officials;
create policy pengkab_officials_super_admin_write on public.pengkab_officials
  for all using (public.is_super_admin())
  with check (public.is_super_admin());

-- =====================================================================
-- 3. PENGUMUMAN & BERITA RESMI PENGKAB
-- =====================================================================
create table if not exists public.pengkab_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'pengumuman',
  summary text,
  content text not null,
  cover_url text,
  is_pinned boolean not null default false,
  is_published boolean not null default true,
  published_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pengkab_announcements_cat_check
    check (category in ('pengumuman', 'berita', 'agenda', 'regulasi'))
);

create index if not exists idx_pengkab_announcements_pub
  on public.pengkab_announcements (is_published, is_pinned desc, published_at desc);

alter table public.pengkab_announcements enable row level security;

drop policy if exists pengkab_announcements_public_read on public.pengkab_announcements;
create policy pengkab_announcements_public_read on public.pengkab_announcements
  for select using (is_published = true or public.is_super_admin());

drop policy if exists pengkab_announcements_super_admin_write on public.pengkab_announcements;
create policy pengkab_announcements_super_admin_write on public.pengkab_announcements
  for all using (public.is_super_admin())
  with check (public.is_super_admin());

-- =====================================================================
-- 4. STRUKTUR PENGURUS TAMBAHAN PER PB
-- =====================================================================
create table if not exists public.club_officials (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  full_name text not null,
  position_title text not null,
  photo_url text,
  phone text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_club_officials_club
  on public.club_officials (club_id, sort_order);

alter table public.club_officials enable row level security;

drop policy if exists club_officials_public_read on public.club_officials;
create policy club_officials_public_read on public.club_officials
  for select using (true);

drop policy if exists club_officials_admin_write on public.club_officials;
create policy club_officials_admin_write on public.club_officials
  for all using (
    public.is_super_admin()
    or exists (
      select 1 from public.clubs c
      where c.id = club_officials.club_id
        and c.admin_user_id = (select auth.uid())
    )
  )
  with check (
    public.is_super_admin()
    or exists (
      select 1 from public.clubs c
      where c.id = club_officials.club_id
        and c.admin_user_id = (select auth.uid())
    )
  );

-- =====================================================================
-- 5. VIEW PUBLIK DIREKTORI ATLET PER PB (AMAN TANPA NIK / KTP)
-- =====================================================================
create or replace view public.public_club_athletes as
select
  a.id,
  a.full_name,
  a.nickname,
  a.gender,
  a.birth_date,
  a.pbsi_id,
  a.club_id,
  coalesce(c.name, a.club_name) as club_name,
  a.photo_url,
  a.created_at
from public.athletes a
left join public.clubs c on c.id = a.club_id;

grant select on public.public_club_athletes to anon, authenticated;

-- =====================================================================
-- 6. PROTEKSI & IZIN UPDATE DATA PRIBADI OLEH AKUN ATLET SENDIRI
-- =====================================================================
-- Atlet boleh memperbarui biodata & berkas miliknya sendiri, namun TIDAK boleh
-- memindahkan club_id / club_name / user_id secara sepihak (wajib lewat Mutasi PB).
create or replace function public.protect_athlete_club_on_self_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  v_role := public.current_role();

  -- Jika pemanggil adalah akun atlet biasa (bukan super_admin / club_admin / tournament_admin)
  -- dan tidak dijalankan dari RPC terpercaya (session_user/current_setting bypass)
  if current_setting('app.bypass_athlete_club_guard', true) = 'on' then
    return new;
  end if;

  if v_role = 'athlete' then
    if new.club_id is distinct from old.club_id
       or new.club_name is distinct from old.club_name
       or new.club_admin_id is distinct from old.club_admin_id
       or new.user_id is distinct from old.user_id then
      raise exception 'Perubahan PB hanya dapat dilakukan melalui mekanisme resmi Mutasi PB.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists athletes_protect_club_self_update on public.athletes;
create trigger athletes_protect_club_self_update
  before update on public.athletes
  for each row execute function public.protect_athlete_club_on_self_update();

drop policy if exists athletes_update_own_profile on public.athletes;
create policy athletes_update_own_profile on public.athletes
  for update using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- =====================================================================
-- 7. PERMOHONAN KEANGGOTAAN ATLET BARU KE PB
-- =====================================================================
create table if not exists public.athlete_membership_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  pbsi_id text not null,
  nik text not null,
  full_name text not null,
  nickname text,
  gender public.gender not null default 'M'::public.gender,
  birth_place text,
  birth_date date not null,
  ktp_address text,
  domicile_address text,
  photo_url text,
  ktp_photo_url text,
  domicile_doc_url text,
  sk_doc_url text,
  other_doc_url text,
  other_doc_label text,
  notes text,
  status text not null default 'pending_club',
  club_reviewed_by uuid references public.profiles (id) on delete set null,
  club_reviewed_at timestamptz,
  club_note text,
  pengkab_reviewed_by uuid references public.profiles (id) on delete set null,
  pengkab_reviewed_at timestamptz,
  pengkab_note text,
  created_athlete_id uuid references public.athletes (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint athlete_membership_status_check
    check (status in ('pending_club', 'pending_pengkab', 'approved', 'rejected'))
);

create index if not exists idx_membership_req_user on public.athlete_membership_requests (user_id);
create index if not exists idx_membership_req_club on public.athlete_membership_requests (club_id, status);
create index if not exists idx_membership_req_status on public.athlete_membership_requests (status, created_at desc);

alter table public.athlete_membership_requests enable row level security;

drop policy if exists membership_req_select on public.athlete_membership_requests;
create policy membership_req_select on public.athlete_membership_requests
  for select using (
    user_id = (select auth.uid())
    or public.is_super_admin()
    or exists (
      select 1 from public.clubs c
      where c.id = athlete_membership_requests.club_id
        and c.admin_user_id = (select auth.uid())
    )
  );

drop policy if exists membership_req_insert_own on public.athlete_membership_requests;
create policy membership_req_insert_own on public.athlete_membership_requests
  for insert with check (
    user_id = (select auth.uid())
    and status = 'pending_club'
  );

drop policy if exists membership_req_delete_own_pending on public.athlete_membership_requests;
create policy membership_req_delete_own_pending on public.athlete_membership_requests
  for delete using (
    (user_id = (select auth.uid()) and status in ('pending_club', 'rejected'))
    or public.is_super_admin()
  );

-- RPC 7a: Cek kecocokan data atlet berdasarkan ID PBSI & NIK (keduanya wajib diisi)
create or replace function public.lookup_athlete_by_identity(
  p_pbsi_id text,
  p_nik text
)
returns table (
  found boolean,
  athlete_id uuid,
  full_name text,
  nickname text,
  gender public.gender,
  birth_date date,
  club_id uuid,
  club_name text,
  pbsi_id text,
  nik text,
  photo_url text,
  already_claimed boolean,
  claimed_by_self boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_pbsi text;
  v_nik text;
  v_row public.athletes%rowtype;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  v_pbsi := nullif(trim(coalesce(p_pbsi_id, '')), '');
  v_nik := nullif(trim(coalesce(p_nik, '')), '');

  if v_pbsi is null or v_nik is null then
    raise exception 'ID PBSI dan NIK wajib diisi keduanya.';
  end if;

  select a.*
  into v_row
  from public.athletes a
  where (nullif(trim(a.pbsi_id), '') is not null and lower(trim(a.pbsi_id)) = lower(v_pbsi))
     or (nullif(trim(a.nik), '') is not null and trim(a.nik) = v_nik)
  order by
    case
      when lower(trim(coalesce(a.pbsi_id, ''))) = lower(v_pbsi) and trim(coalesce(a.nik, '')) = v_nik then 0
      when trim(coalesce(a.nik, '')) = v_nik then 1
      else 2
    end
  limit 1;

  if not found then
    return query select false, null::uuid, null::text, null::text, null::public.gender, null::date,
                        null::uuid, null::text, null::text, null::text, null::text, false, false;
    return;
  end if;

  return query
  select
    true,
    v_row.id,
    v_row.full_name,
    v_row.nickname,
    v_row.gender,
    v_row.birth_date,
    v_row.club_id,
    coalesce((select c.name from public.clubs c where c.id = v_row.club_id), v_row.club_name),
    v_row.pbsi_id,
    v_row.nik,
    v_row.photo_url,
    (v_row.user_id is not null and v_row.user_id <> v_uid),
    (v_row.user_id = v_uid);
end;
$$;

grant execute on function public.lookup_athlete_by_identity(text, text) to authenticated;

-- RPC 7b: Sinkronkan / Tarik data atlet yang sudah ada ke akun login atlet
create or replace function public.claim_athlete_profile(
  p_pbsi_id text,
  p_nik text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_pbsi text;
  v_nik text;
  v_existing_own uuid;
  v_row public.athletes%rowtype;
  v_club_name text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  v_pbsi := nullif(trim(coalesce(p_pbsi_id, '')), '');
  v_nik := nullif(trim(coalesce(p_nik, '')), '');

  if v_pbsi is null or v_nik is null then
    raise exception 'ID PBSI dan NIK wajib diisi keduanya.';
  end if;

  select a.id into v_existing_own
  from public.athletes a
  where a.user_id = v_uid
  limit 1;

  if v_existing_own is not null then
    return v_existing_own;
  end if;

  select a.*
  into v_row
  from public.athletes a
  where (nullif(trim(a.pbsi_id), '') is not null and lower(trim(a.pbsi_id)) = lower(v_pbsi))
     or (nullif(trim(a.nik), '') is not null and trim(a.nik) = v_nik)
  order by
    case
      when lower(trim(coalesce(a.pbsi_id, ''))) = lower(v_pbsi) and trim(coalesce(a.nik, '')) = v_nik then 0
      when trim(coalesce(a.nik, '')) = v_nik then 1
      else 2
    end
  limit 1;

  if not found then
    raise exception 'Data atlet dengan ID PBSI / NIK tersebut belum ditemukan. Silakan ajukan keanggotaan PB baru.';
  end if;

  if v_row.user_id is not null and v_row.user_id <> v_uid then
    raise exception 'Data atlet ini sudah ditautkan ke akun lain. Hubungi Admin PB atau Pengkab PBSI Pohuwato.';
  end if;

  perform set_config('app.bypass_athlete_club_guard', 'on', true);

  update public.athletes
  set
    user_id = v_uid,
    pbsi_id = coalesce(nullif(trim(pbsi_id), ''), v_pbsi),
    nik = coalesce(nullif(trim(nik), ''), v_nik)
  where id = v_row.id;

  select coalesce(c.name, v_row.club_name)
  into v_club_name
  from public.clubs c
  where c.id = v_row.club_id;

  update public.profiles
  set
    full_name = coalesce(nullif(trim(v_row.full_name), ''), full_name),
    club_id = v_row.club_id,
    club_name = coalesce(v_club_name, v_row.club_name)
  where id = v_uid;

  return v_row.id;
end;
$$;

grant execute on function public.claim_athlete_profile(text, text) to authenticated;

-- RPC 7c: Verifikasi berjenjang permohonan keanggotaan PB (Admin PB -> Pengkab PBSI)
create or replace function public.review_membership_request(
  p_request_id uuid,
  p_action text,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_req public.athlete_membership_requests%rowtype;
  v_club public.clubs%rowtype;
  v_is_super boolean;
  v_is_club_admin boolean;
  v_athlete_id uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Akses ditolak.';
  end if;

  if p_action not in ('approve', 'reject') then
    raise exception 'Aksi tidak valid (approve/reject).';
  end if;

  select * into v_req
  from public.athlete_membership_requests
  where id = p_request_id;

  if not found then
    raise exception 'Permohonan keanggotaan tidak ditemukan.';
  end if;

  select * into v_club
  from public.clubs
  where id = v_req.club_id;

  v_is_super := public.is_super_admin();
  v_is_club_admin := (v_club.admin_user_id = v_uid);

  if v_req.status = 'pending_club' then
    if not (v_is_club_admin or v_is_super) then
      raise exception 'Hanya Admin PB tujuan atau Admin Pengkab yang dapat memverifikasi tahap ini.';
    end if;

    if p_action = 'reject' then
      update public.athlete_membership_requests
      set
        status = 'rejected',
        club_reviewed_by = v_uid,
        club_reviewed_at = now(),
        club_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;
      return 'rejected';
    else
      update public.athlete_membership_requests
      set
        status = 'pending_pengkab',
        club_reviewed_by = v_uid,
        club_reviewed_at = now(),
        club_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;
      return 'pending_pengkab';
    end if;

  elsif v_req.status = 'pending_pengkab' then
    if not v_is_super then
      raise exception 'Hanya Admin Pengkab PBSI Pohuwato (Super Admin) yang dapat melakukan validasi akhir.';
    end if;

    if p_action = 'reject' then
      update public.athlete_membership_requests
      set
        status = 'rejected',
        pengkab_reviewed_by = v_uid,
        pengkab_reviewed_at = now(),
        pengkab_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;
      return 'rejected';
    else
      -- Pastikan belum terikat ke atlet lain
      select a.id into v_athlete_id
      from public.athletes a
      where a.user_id = v_req.user_id
      limit 1;

      perform set_config('app.bypass_athlete_club_guard', 'on', true);

      if v_athlete_id is null then
        insert into public.athletes (
          full_name,
          nickname,
          gender,
          birth_place,
          birth_date,
          pbsi_id,
          nik,
          ktp_address,
          domicile_address,
          photo_url,
          ktp_photo_url,
          domicile_doc_url,
          sk_doc_url,
          other_doc_url,
          other_doc_label,
          club_id,
          club_name,
          club_admin_id,
          user_id,
          created_by
        )
        values (
          v_req.full_name,
          v_req.nickname,
          v_req.gender,
          v_req.birth_place,
          v_req.birth_date,
          v_req.pbsi_id,
          v_req.nik,
          v_req.ktp_address,
          v_req.domicile_address,
          v_req.photo_url,
          v_req.ktp_photo_url,
          v_req.domicile_doc_url,
          v_req.sk_doc_url,
          v_req.other_doc_url,
          v_req.other_doc_label,
          v_club.id,
          v_club.name,
          v_club.admin_user_id,
          v_req.user_id,
          v_uid
        )
        returning id into v_athlete_id;
      else
        update public.athletes
        set
          club_id = v_club.id,
          club_name = v_club.name,
          club_admin_id = v_club.admin_user_id
        where id = v_athlete_id;
      end if;

      update public.profiles
      set
        full_name = v_req.full_name,
        club_id = v_club.id,
        club_name = v_club.name
      where id = v_req.user_id;

      update public.athlete_membership_requests
      set
        status = 'approved',
        pengkab_reviewed_by = v_uid,
        pengkab_reviewed_at = now(),
        pengkab_note = nullif(trim(coalesce(p_note, '')), ''),
        created_athlete_id = v_athlete_id,
        updated_at = now()
      where id = p_request_id;

      return 'approved';
    end if;
  else
    raise exception 'Permohonan ini sudah selesai diproses (status: %).', v_req.status;
  end if;
end;
$$;

grant execute on function public.review_membership_request(uuid, text, text) to authenticated;

-- =====================================================================
-- 8. PERMOHONAN MUTASI PB ANTAR-KLUB
-- Alur: Atlet -> PB Tujuan -> PB Asal -> Validasi Akhir Pengkab PBSI
-- =====================================================================
create table if not exists public.athlete_transfer_requests (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  requester_user_id uuid not null references public.profiles (id) on delete cascade,
  origin_club_id uuid not null references public.clubs (id) on delete restrict,
  target_club_id uuid not null references public.clubs (id) on delete restrict,
  reason text not null,
  supporting_doc_url text,
  status text not null default 'pending_target_club',
  target_club_reviewed_by uuid references public.profiles (id) on delete set null,
  target_club_reviewed_at timestamptz,
  target_club_note text,
  origin_club_reviewed_by uuid references public.profiles (id) on delete set null,
  origin_club_reviewed_at timestamptz,
  origin_club_note text,
  pengkab_reviewed_by uuid references public.profiles (id) on delete set null,
  pengkab_reviewed_at timestamptz,
  pengkab_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint athlete_transfer_diff_clubs check (origin_club_id <> target_club_id),
  constraint athlete_transfer_status_check
    check (status in ('pending_target_club', 'pending_origin_club', 'pending_pengkab', 'approved', 'rejected', 'cancelled'))
);

create index if not exists idx_transfer_req_athlete on public.athlete_transfer_requests (athlete_id, created_at desc);
create index if not exists idx_transfer_req_target on public.athlete_transfer_requests (target_club_id, status);
create index if not exists idx_transfer_req_origin on public.athlete_transfer_requests (origin_club_id, status);
create index if not exists idx_transfer_req_status on public.athlete_transfer_requests (status, created_at desc);

alter table public.athlete_transfer_requests enable row level security;

drop policy if exists transfer_req_select on public.athlete_transfer_requests;
create policy transfer_req_select on public.athlete_transfer_requests
  for select using (
    requester_user_id = (select auth.uid())
    or public.is_super_admin()
    or exists (
      select 1 from public.clubs c
      where c.id in (athlete_transfer_requests.origin_club_id, athlete_transfer_requests.target_club_id)
        and c.admin_user_id = (select auth.uid())
    )
  );

drop policy if exists transfer_req_insert_own on public.athlete_transfer_requests;
create policy transfer_req_insert_own on public.athlete_transfer_requests
  for insert with check (
    requester_user_id = (select auth.uid())
    and status = 'pending_target_club'
    and exists (
      select 1 from public.athletes a
      where a.id = athlete_transfer_requests.athlete_id
        and a.user_id = (select auth.uid())
        and a.club_id = athlete_transfer_requests.origin_club_id
    )
  );

-- RPC 8a: Review & Eksekusi Mutasi PB
create or replace function public.review_transfer_request(
  p_request_id uuid,
  p_action text,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_req public.athlete_transfer_requests%rowtype;
  v_origin_club public.clubs%rowtype;
  v_target_club public.clubs%rowtype;
  v_is_super boolean;
  v_is_target_admin boolean;
  v_is_origin_admin boolean;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Akses ditolak.';
  end if;

  if p_action not in ('approve', 'reject', 'cancel') then
    raise exception 'Aksi tidak valid (approve/reject/cancel).';
  end if;

  select * into v_req
  from public.athlete_transfer_requests
  where id = p_request_id;

  if not found then
    raise exception 'Permohonan mutasi tidak ditemukan.';
  end if;

  if p_action = 'cancel' then
    if v_req.requester_user_id <> v_uid and not public.is_super_admin() then
      raise exception 'Hanya pemohon yang dapat membatalkan permohonan mutasi.';
    end if;
    if v_req.status <> 'pending_target_club' then
      raise exception 'Permohonan hanya dapat dibatalkan saat masih menunggu PB tujuan.';
    end if;
    update public.athlete_transfer_requests
    set status = 'cancelled', updated_at = now()
    where id = p_request_id;
    return 'cancelled';
  end if;

  select * into v_origin_club from public.clubs where id = v_req.origin_club_id;
  select * into v_target_club from public.clubs where id = v_req.target_club_id;

  v_is_super := public.is_super_admin();
  v_is_target_admin := (v_target_club.admin_user_id = v_uid);
  v_is_origin_admin := (v_origin_club.admin_user_id = v_uid);

  -- Tahap 1: Persetujuan PB Tujuan
  if v_req.status = 'pending_target_club' then
    if not (v_is_target_admin or v_is_super) then
      raise exception 'Hanya Admin/Ketua PB Tujuan atau Admin Pengkab yang dapat memproses tahap ini.';
    end if;

    if p_action = 'reject' then
      update public.athlete_transfer_requests
      set
        status = 'rejected',
        target_club_reviewed_by = v_uid,
        target_club_reviewed_at = now(),
        target_club_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;
      return 'rejected';
    else
      update public.athlete_transfer_requests
      set
        status = 'pending_origin_club',
        target_club_reviewed_by = v_uid,
        target_club_reviewed_at = now(),
        target_club_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;
      return 'pending_origin_club';
    end if;

  -- Tahap 2: Persetujuan Pelepasan dari PB Asal
  elsif v_req.status = 'pending_origin_club' then
    if not (v_is_origin_admin or v_is_super) then
      raise exception 'Hanya Admin/Ketua PB Asal atau Admin Pengkab yang dapat memproses tahap ini.';
    end if;

    if p_action = 'reject' then
      update public.athlete_transfer_requests
      set
        status = 'rejected',
        origin_club_reviewed_by = v_uid,
        origin_club_reviewed_at = now(),
        origin_club_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;
      return 'rejected';
    else
      update public.athlete_transfer_requests
      set
        status = 'pending_pengkab',
        origin_club_reviewed_by = v_uid,
        origin_club_reviewed_at = now(),
        origin_club_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;
      return 'pending_pengkab';
    end if;

  -- Tahap 3: Validasi Akhir Pengkab PBSI Pohuwato
  elsif v_req.status = 'pending_pengkab' then
    if not v_is_super then
      raise exception 'Hanya Admin Pengkab PBSI Pohuwato (Super Admin) yang dapat melakukan validasi akhir mutasi.';
    end if;

    if p_action = 'reject' then
      update public.athlete_transfer_requests
      set
        status = 'rejected',
        pengkab_reviewed_by = v_uid,
        pengkab_reviewed_at = now(),
        pengkab_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;
      return 'rejected';
    else
      perform set_config('app.bypass_athlete_club_guard', 'on', true);

      -- Pindahkan atlet ke PB baru secara atomik
      update public.athletes
      set
        club_id = v_target_club.id,
        club_name = v_target_club.name,
        club_admin_id = v_target_club.admin_user_id
      where id = v_req.athlete_id;

      update public.profiles
      set
        club_id = v_target_club.id,
        club_name = v_target_club.name
      where id = v_req.requester_user_id;

      update public.athlete_transfer_requests
      set
        status = 'approved',
        pengkab_reviewed_by = v_uid,
        pengkab_reviewed_at = now(),
        pengkab_note = nullif(trim(coalesce(p_note, '')), ''),
        updated_at = now()
      where id = p_request_id;

      return 'approved';
    end if;
  else
    raise exception 'Permohonan mutasi ini sudah selesai diproses (status: %).', v_req.status;
  end if;
end;
$$;

grant execute on function public.review_transfer_request(uuid, text, text) to authenticated;

-- =====================================================================
-- 9. MENU NGOBROL (WHATSAPP GRUP KOMUNITAS + REALTIME)
-- =====================================================================
create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null,
  description text,
  room_type text not null default 'global',
  club_id uuid references public.clubs (id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint chat_rooms_type_check check (room_type in ('global', 'officials', 'club'))
);

create unique index if not exists idx_chat_rooms_club_unique
  on public.chat_rooms (club_id)
  where club_id is not null;

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  sender_name text not null,
  sender_role text not null,
  sender_club_name text,
  sender_avatar_url text,
  content text not null,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  constraint chat_messages_content_check check (length(trim(content)) >= 1 and length(content) <= 2000)
);

create index if not exists idx_chat_messages_room_time
  on public.chat_messages (room_id, created_at desc);

-- Seed ruang obrolan bawaan
insert into public.chat_rooms (slug, name, description, room_type)
values
  (
    'pbsi-pohuwato-umum',
    'Grup Utama PBSI Pohuwato',
    'Wadah silaturahmi & informasi bersama seluruh Pengurus, PB, Pelatih, Wasit, dan Atlet PBSI Pohuwato.',
    'global'
  ),
  (
    'koordinasi-pengkab-pb',
    'Koordinasi Pengkab & Admin PB',
    'Ruang koordinasi khusus Pengurus Pengkab PBSI Pohuwato, Admin PB, dan Panitia Turnamen.',
    'officials'
  )
on conflict (slug) do nothing;

-- Auto-buat grup internal untuk setiap PB yang sudah ada
insert into public.chat_rooms (name, description, room_type, club_id)
select
  'Grup Internal ' || c.name,
  'Ruang obrolan internal pengurus dan atlet ' || c.name,
  'club',
  c.id
from public.clubs c
on conflict (club_id) where club_id is not null do nothing;

-- Trigger otomatis buat grup internal saat PB baru ditambahkan
create or replace function public.auto_create_club_chat_room()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.chat_rooms (name, description, room_type, club_id)
  values (
    'Grup Internal ' || new.name,
    'Ruang obrolan internal pengurus dan atlet ' || new.name,
    'club',
    new.id
  )
  on conflict (club_id) where club_id is not null do update
    set name = excluded.name,
        description = excluded.description;
  return new;
end;
$$;

drop trigger if exists clubs_auto_chat_room on public.clubs;
create trigger clubs_auto_chat_room
  after insert or update of name on public.clubs
  for each row execute function public.auto_create_club_chat_room();

-- Helper akses ruang obrolan
create or replace function public.can_access_chat_room(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.chat_rooms r
    where r.id = p_room_id
      and r.is_active = true
      and (
        public.is_super_admin()
        or r.room_type = 'global'
        or (
          r.room_type = 'officials'
          and public.current_role() in ('super_admin', 'tournament_admin', 'club_admin')
        )
        or (
          r.room_type = 'club'
          and r.club_id is not null
          and (
            exists (
              select 1 from public.clubs c
              where c.id = r.club_id and c.admin_user_id = (select auth.uid())
            )
            or exists (
              select 1 from public.profiles p
              where p.id = (select auth.uid()) and p.club_id = r.club_id
            )
            or exists (
              select 1 from public.athletes a
              where a.user_id = (select auth.uid()) and a.club_id = r.club_id
            )
          )
        )
      )
  );
$$;

alter table public.chat_rooms enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists chat_rooms_select_access on public.chat_rooms;
create policy chat_rooms_select_access on public.chat_rooms
  for select using (
    auth.role() = 'authenticated'
    and public.can_access_chat_room(id)
  );

drop policy if exists chat_rooms_super_admin_write on public.chat_rooms;
create policy chat_rooms_super_admin_write on public.chat_rooms
  for all using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists chat_messages_select_access on public.chat_messages;
create policy chat_messages_select_access on public.chat_messages
  for select using (
    auth.role() = 'authenticated'
    and public.can_access_chat_room(room_id)
  );

drop policy if exists chat_messages_insert_access on public.chat_messages;
create policy chat_messages_insert_access on public.chat_messages
  for insert with check (
    auth.role() = 'authenticated'
    and sender_id = (select auth.uid())
    and public.can_access_chat_room(room_id)
  );

drop policy if exists chat_messages_update_own_or_admin on public.chat_messages;
create policy chat_messages_update_own_or_admin on public.chat_messages
  for update using (
    sender_id = (select auth.uid())
    or public.is_super_admin()
  )
  with check (
    sender_id = (select auth.uid())
    or public.is_super_admin()
  );

-- Aktifkan Supabase Realtime untuk chat_messages
do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception
  when duplicate_object then null;
end $$;

-- =====================================================================
-- 10. STORAGE BUCKET PORTAL MEDIA
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('portal-media', 'portal-media', true)
on conflict (id) do update set public = true;

drop policy if exists portal_media_public_read on storage.objects;
create policy portal_media_public_read on storage.objects
  for select using (bucket_id = 'portal-media');

drop policy if exists portal_media_auth_insert on storage.objects;
create policy portal_media_auth_insert on storage.objects
  for insert with check (
    bucket_id = 'portal-media'
    and auth.role() = 'authenticated'
  );

drop policy if exists portal_media_auth_update on storage.objects;
create policy portal_media_auth_update on storage.objects
  for update using (
    bucket_id = 'portal-media'
    and auth.role() = 'authenticated'
  );

drop policy if exists portal_media_auth_delete on storage.objects;
create policy portal_media_auth_delete on storage.objects
  for delete using (
    bucket_id = 'portal-media'
    and auth.role() = 'authenticated'
  );
