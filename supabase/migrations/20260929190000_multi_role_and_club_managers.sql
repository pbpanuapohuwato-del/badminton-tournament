-- Multi-Role per Akun + Admin PB Pendamping (Opsi A)
-- Memungkinkan 1 akun memiliki kombinasi beberapa peran sekaligus:
--   super_admin, tournament_admin, club_admin, referee, athlete
-- Serta memungkinkan Admin PB Utama menunjuk Admin PB Pendamping (mis. Sekretaris/Official PB)
-- dari atlet/anggota PB yang bersangkutan.

-- =====================================================================
-- 1. KOLOM profiles.roles (ARRAY OF app_role) + BACKFILL
-- =====================================================================
alter table public.profiles
  add column if not exists roles public.app_role[];

update public.profiles
set roles = array[role]
where roles is null or array_length(roles, 1) is null;

-- Pastikan setiap akun tetap memuat peran utamanya di dalam array roles
update public.profiles
set roles = array_prepend(role, roles)
where not (role = any(roles));

-- Perkaya otomatis berdasarkan relasi aktif yang sudah ada:
-- a) Panitia turnamen di tournament_admins -> pastikan punya 'tournament_admin'
update public.profiles p
set roles = array_append(p.roles, 'tournament_admin'::public.app_role)
where exists (
  select 1 from public.tournament_admins ta where ta.user_id = p.id
)
  and not ('tournament_admin'::public.app_role = any(p.roles));

-- b) Admin PB di clubs.admin_user_id -> pastikan punya 'club_admin'
update public.profiles p
set roles = array_append(p.roles, 'club_admin'::public.app_role)
where exists (
  select 1 from public.clubs c where c.admin_user_id = p.id
)
  and not ('club_admin'::public.app_role = any(p.roles));

-- c) Akun yang tertaut ke data atlet -> pastikan punya 'athlete'
update public.profiles p
set roles = array_append(p.roles, 'athlete'::public.app_role)
where exists (
  select 1 from public.athletes a where a.user_id = p.id
)
  and not ('athlete'::public.app_role = any(p.roles));

alter table public.profiles
  alter column roles set default array['athlete'::public.app_role],
  alter column roles set not null;

alter table public.profiles
  drop constraint if exists profiles_roles_non_empty;

alter table public.profiles
  add constraint profiles_roles_non_empty
  check (array_length(roles, 1) >= 1);

create index if not exists idx_profiles_roles
  on public.profiles using gin (roles);

-- =====================================================================
-- 2. TABEL ADMIN PB PENDAMPING (club_managers) — OPSI A
-- =====================================================================
create table if not exists public.club_managers (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  position_label text not null default 'Admin PB Pendamping',
  assigned_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (club_id, user_id)
);

create index if not exists idx_club_managers_club on public.club_managers (club_id);
create index if not exists idx_club_managers_user on public.club_managers (user_id);

alter table public.club_managers enable row level security;

drop policy if exists club_managers_select_authenticated on public.club_managers;
create policy club_managers_select_authenticated on public.club_managers
  for select using (auth.role() = 'authenticated');

-- =====================================================================
-- 3. FUNGSI HELPER MULTI-ROLE & KEPEMILIKAN PB
-- =====================================================================
create or replace function public.has_role(p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and (p.role = p_role or p_role = any(p.roles))
  );
$$;

create or replace function public.has_any_role(p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and (p.role = any(p_roles) or p.roles && p_roles)
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('super_admin'::public.app_role);
$$;

create or replace function public.manages_club(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_club_id is not null and (
    public.is_super_admin()
    or exists (
      select 1 from public.clubs c
      where c.id = p_club_id
        and c.admin_user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.club_managers cm
      where cm.club_id = p_club_id
        and cm.user_id = (select auth.uid())
    )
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
        or (a.club_id is not null and public.manages_club(a.club_id))
      )
  );
$$;

-- Policy tulis untuk club_managers (hanya Super Admin atau Admin PB Utama)
drop policy if exists club_managers_write_owner on public.club_managers;
create policy club_managers_write_owner on public.club_managers
  for all using (
    public.is_super_admin()
    or exists (
      select 1 from public.clubs c
      where c.id = club_managers.club_id
        and c.admin_user_id = (select auth.uid())
    )
  )
  with check (
    public.is_super_admin()
    or exists (
      select 1 from public.clubs c
      where c.id = club_managers.club_id
        and c.admin_user_id = (select auth.uid())
    )
  );

-- =====================================================================
-- 4. TRIGGER PROTEKSI & SINKRONISASI MULTI-ROLE PADA profiles
-- =====================================================================
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dedup public.app_role[];
  v_allow_sync boolean;
  v_was_super boolean;
  v_is_super boolean;
begin
  v_allow_sync := (current_setting('app.allow_role_sync', true) = 'on');

  -- Normalisasi & deduplikasi roles agar selalu valid dan memuat role utama
  if new.roles is null or array_length(new.roles, 1) is null then
    new.roles := array[coalesce(new.role, 'athlete'::public.app_role)];
  else
    select array_agg(r order by first_ord)
    into v_dedup
    from (
      select r, min(ord) as first_ord
      from unnest(new.roles) with ordinality as t(r, ord)
      where r is not null
      group by r
    ) s;
    new.roles := coalesce(v_dedup, array[coalesce(new.role, 'athlete'::public.app_role)]);
  end if;

  if new.role is null then
    new.role := new.roles[1];
  end if;

  if tg_op = 'UPDATE' then
    -- Jika hanya role utama yang berubah, pastikan masuk di roles
    if new.role is distinct from old.role and new.roles is not distinct from old.roles then
      if not (new.role = any(new.roles)) then
        new.roles := array_prepend(new.role, new.roles);
      end if;
    -- Jika array roles berubah dan role utama lama tidak ada lagi, jadikan elemen pertama sebagai role utama
    elsif new.roles is distinct from old.roles and not (new.role = any(new.roles)) then
      new.role := new.roles[1];
    elsif not (new.role = any(new.roles)) then
      new.roles := array_prepend(new.role, new.roles);
    end if;

    if (new.role is distinct from old.role or new.roles is distinct from old.roles) then
      if not v_allow_sync and not public.is_super_admin() then
        raise exception 'Hanya super admin yang dapat mengubah peran pengguna';
      end if;

      v_was_super := (old.role = 'super_admin'::public.app_role or 'super_admin'::public.app_role = any(old.roles));
      v_is_super := (new.role = 'super_admin'::public.app_role or 'super_admin'::public.app_role = any(new.roles));

      if v_was_super and not v_is_super
         and (
           select count(*)
           from public.profiles
           where role = 'super_admin'::public.app_role
              or 'super_admin'::public.app_role = any(roles)
         ) <= 1 then
        raise exception 'Tidak dapat mencabut peran super admin terakhir';
      end if;
    end if;

    if (new.account_status is distinct from old.account_status
        or new.account_verification_note is distinct from old.account_verification_note) then
      if not v_allow_sync
         and not public.has_any_role(array['super_admin'::public.app_role, 'tournament_admin'::public.app_role]) then
        raise exception 'Hanya admin turnamen atau super admin yang dapat memverifikasi akun';
      end if;
    end if;
  else
    if not (new.role = any(new.roles)) then
      new.roles := array_prepend(new.role, new.roles);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
  before insert or update on public.profiles
  for each row execute function public.protect_profile_role();

-- Helper internal untuk menambahkan peran ke profil secara aman
create or replace function public.append_profile_role(
  p_user_id uuid,
  p_role public.app_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or p_role is null then
    return;
  end if;

  perform set_config('app.allow_role_sync', 'on', true);

  update public.profiles
  set roles = array_append(roles, p_role)
  where id = p_user_id
    and not (p_role = any(roles));
end;
$$;

-- Sinkronisasi otomatis saat menunjuk Panitia Turnamen -> tambah peran tournament_admin
create or replace function public.sync_tournament_admin_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.append_profile_role(new.user_id, 'tournament_admin'::public.app_role);
  return new;
end;
$$;

drop trigger if exists tournament_admins_sync_role on public.tournament_admins;
create trigger tournament_admins_sync_role
  after insert on public.tournament_admins
  for each row execute function public.sync_tournament_admin_role();

-- Perbarui sync_club_changes agar penunjukan admin_user_id otomatis menambah peran club_admin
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

  if new.club_scope is distinct from old.club_scope
     or new.origin_region is distinct from old.origin_region then
    update public.profiles
    set
      club_scope = new.club_scope,
      origin_region = new.origin_region
    where club_id = new.id or id = new.admin_user_id;
  end if;

  if new.admin_user_id is distinct from old.admin_user_id then
    update public.athletes
    set club_admin_id = new.admin_user_id
    where club_id = new.id;

    if old.admin_user_id is not null then
      update public.profiles
      set club_id = null
      where id = old.admin_user_id and club_id = new.id;
    end if;

    if new.admin_user_id is not null then
      perform set_config('app.allow_role_sync', 'on', true);
      update public.profiles
      set
        club_id = new.id,
        club_name = new.name,
        club_pbsi_id = coalesce(new.pbsi_id, club_pbsi_id),
        club_logo_url = coalesce(new.logo_url, club_logo_url),
        club_scope = new.club_scope,
        origin_region = new.origin_region,
        roles = case
          when 'club_admin'::public.app_role = any(roles) then roles
          else array_append(roles, 'club_admin'::public.app_role)
        end
      where id = new.admin_user_id;
    end if;
  end if;

  return new;
end;
$$;

-- =====================================================================
-- 5. PEMBARUAN SELURUH RLS POLICY AGAR MULTI-ROLE & CO-ADMIN PB AKTIF
-- =====================================================================

-- 5a. profiles
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select using (
    id = (select auth.uid())
    or public.is_super_admin()
    or (
      public.has_role('tournament_admin'::public.app_role)
      and (
        role in ('club_admin'::public.app_role, 'referee'::public.app_role)
        or roles && array['club_admin'::public.app_role, 'referee'::public.app_role]
      )
    )
    or exists (
      select 1 from public.athletes a
      where a.user_id = profiles.id
        and a.club_id is not null
        and public.manages_club(a.club_id)
    )
    or exists (
      select 1 from public.club_managers cm
      where cm.user_id = profiles.id
        and public.manages_club(cm.club_id)
    )
  );

drop policy if exists profiles_update_tournament_admin_pb on public.profiles;
create policy profiles_update_tournament_admin_pb on public.profiles
  for update using (
    public.has_role('tournament_admin'::public.app_role)
    and (
      role = 'club_admin'::public.app_role
      or 'club_admin'::public.app_role = any(roles)
    )
  )
  with check (
    public.has_role('tournament_admin'::public.app_role)
    and (
      role = 'club_admin'::public.app_role
      or 'club_admin'::public.app_role = any(roles)
    )
  );

-- 5b. tournaments
drop policy if exists tournaments_insert_creator on public.tournaments;
create policy tournaments_insert_creator on public.tournaments
  for insert with check (
    public.has_any_role(array['super_admin'::public.app_role, 'tournament_admin'::public.app_role])
    and created_by = (select auth.uid())
  );

-- 5c. athletes + guard self update
create or replace function public.protect_athlete_club_on_self_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('app.bypass_athlete_club_guard', true) = 'on' then
    return new;
  end if;

  if not public.has_any_role(array['super_admin'::public.app_role, 'tournament_admin'::public.app_role, 'club_admin'::public.app_role]) then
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

drop policy if exists athletes_insert_self_or_admin on public.athletes;
create policy athletes_insert_self_or_admin on public.athletes
  for insert with check (
    public.has_any_role(array['super_admin'::public.app_role, 'tournament_admin'::public.app_role])
    or (
      public.has_role('club_admin'::public.app_role)
      and (
        club_admin_id = (select auth.uid())
        or (club_id is not null and public.manages_club(club_id))
      )
    )
    or (
      public.has_role('athlete'::public.app_role)
      and user_id = (select auth.uid())
    )
  );

drop policy if exists athletes_update_owner_or_admin on public.athletes;
create policy athletes_update_owner_or_admin on public.athletes
  for update using (
    public.is_super_admin()
    or (public.has_role('tournament_admin'::public.app_role) and created_by = (select auth.uid()))
    or club_admin_id = (select auth.uid())
    or (club_id is not null and public.manages_club(club_id))
    or user_id = (select auth.uid())
  )
  with check (
    public.is_super_admin()
    or (public.has_role('tournament_admin'::public.app_role) and created_by = (select auth.uid()))
    or club_admin_id = (select auth.uid())
    or (club_id is not null and public.manages_club(club_id))
    or user_id = (select auth.uid())
  );

drop policy if exists athletes_delete_admin on public.athletes;
create policy athletes_delete_admin on public.athletes
  for delete using (
    public.is_super_admin()
    or (public.has_role('tournament_admin'::public.app_role) and created_by = (select auth.uid()))
    or club_admin_id = (select auth.uid())
    or (club_id is not null and public.manages_club(club_id))
  );

-- 5d. matches & tie_submatches (Wasit multi-role)
drop policy if exists matches_update_referee on public.matches;
create policy matches_update_referee on public.matches
  for update using (
    public.has_role('referee'::public.app_role)
    and referee_id = (select auth.uid())
  )
  with check (
    public.has_role('referee'::public.app_role)
    and referee_id = (select auth.uid())
  );

drop policy if exists tie_submatches_update_referee on public.tie_submatches;
create policy tie_submatches_update_referee on public.tie_submatches
  for update using (
    public.has_role('referee'::public.app_role)
    and exists (
      select 1 from public.matches m
      where m.id = match_id and m.referee_id = (select auth.uid())
    )
  )
  with check (
    public.has_role('referee'::public.app_role)
    and exists (
      select 1 from public.matches m
      where m.id = match_id and m.referee_id = (select auth.uid())
    )
  );

-- 5e. clubs & club_officials (Admin PB Utama + Admin PB Pendamping)
drop policy if exists clubs_update_own_admin on public.clubs;
create policy clubs_update_own_admin on public.clubs
  for update using (public.manages_club(id))
  with check (public.manages_club(id));

drop policy if exists club_officials_admin_write on public.club_officials;
create policy club_officials_admin_write on public.club_officials
  for all using (public.manages_club(club_id))
  with check (public.manages_club(club_id));

-- 5f. athlete_membership_requests & athlete_transfer_requests (Co-Admin PB dapat ikut melihat)
drop policy if exists membership_req_select on public.athlete_membership_requests;
create policy membership_req_select on public.athlete_membership_requests
  for select using (
    user_id = (select auth.uid())
    or public.manages_club(club_id)
  );

drop policy if exists transfer_req_select on public.athlete_transfer_requests;
create policy transfer_req_select on public.athlete_transfer_requests
  for select using (
    requester_user_id = (select auth.uid())
    or public.manages_club(origin_club_id)
    or public.manages_club(target_club_id)
  );

-- 5g. can_access_chat_room & can_self_register_category (mendukung multi-role & club_managers)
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
          and (
            public.has_any_role(array['super_admin'::public.app_role, 'tournament_admin'::public.app_role])
            or (
              public.has_role('club_admin'::public.app_role)
              and exists (
                select 1
                from public.clubs c
                where c.club_scope = 'pohuwato_member'
                  and c.status = 'active'
                  and (
                    c.admin_user_id = (select auth.uid())
                    or exists (
                      select 1 from public.club_managers cm
                      where cm.club_id = c.id and cm.user_id = (select auth.uid())
                    )
                    or exists (
                      select 1 from public.profiles p
                      where p.id = (select auth.uid()) and p.club_id = c.id
                    )
                  )
              )
            )
          )
        )
        or (
          r.room_type = 'club'
          and r.club_id is not null
          and exists (
            select 1 from public.clubs c
            where c.id = r.club_id
              and c.club_scope = 'pohuwato_member'
              and c.status = 'active'
              and (
                public.manages_club(c.id)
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
      )
  );
$$;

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
      and (
        c.eligibility_scope = 'open'
        or public.is_super_admin()
        or (
          c.eligibility_scope = 'pohuwato_only'
          and (
            exists (
              select 1
              from public.profiles p
              left join public.clubs cl on cl.id = p.club_id
              where p.id = (select auth.uid())
                and coalesce(cl.club_scope, p.club_scope, 'pohuwato_non_member') in ('pohuwato_member', 'pohuwato_non_member')
            )
            or exists (
              select 1
              from public.club_managers cm
              join public.clubs cl on cl.id = cm.club_id
              where cm.user_id = (select auth.uid())
                and cl.club_scope in ('pohuwato_member', 'pohuwato_non_member')
            )
          )
        )
        or (
          c.eligibility_scope = 'pohuwato_members_only'
          and (
            exists (
              select 1
              from public.profiles p
              join public.clubs cl on cl.id = p.club_id
              where p.id = (select auth.uid())
                and cl.club_scope = 'pohuwato_member'
                and cl.status = 'active'
            )
            or exists (
              select 1
              from public.club_managers cm
              join public.clubs cl on cl.id = cm.club_id
              where cm.user_id = (select auth.uid())
                and cl.club_scope = 'pohuwato_member'
                and cl.status = 'active'
            )
          )
        )
      )
  );
$$;

-- =====================================================================
-- 6. PERBARUI RPC VERIFIKASI KEANGGOTAAN & MUTASI (CO-ADMIN PB AKTIF)
-- =====================================================================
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
  v_is_club_admin := public.manages_club(v_club.id);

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

      perform public.append_profile_role(v_req.user_id, 'athlete'::public.app_role);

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
  v_is_target_admin := public.manages_club(v_target_club.id);
  v_is_origin_admin := public.manages_club(v_origin_club.id);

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

      -- Jika atlet yang pindah sebelumnya menjadi admin pendamping PB asal, lepaskan
      delete from public.club_managers
      where club_id = v_origin_club.id
        and user_id = v_req.requester_user_id;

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

-- =====================================================================
-- 7. RPC MANAJEMEN PENGGUNA MULTI-ROLE & ADMIN PB PENDAMPING
-- =====================================================================

-- 7a. Perbarui admin_list_users agar menyertakan kolom roles[]
drop function if exists public.admin_list_users();

create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  role public.app_role,
  roles public.app_role[],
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
    p.roles,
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

-- 7b. Perbarui admin_list_pb_accounts agar mendukung multi-role
drop function if exists public.admin_list_pb_accounts();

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
  club_scope text,
  origin_region text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_any_role(array['super_admin'::public.app_role, 'tournament_admin'::public.app_role]) then
    raise exception 'Hanya admin turnamen atau super admin yang dapat melihat daftar akun PB';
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
    coalesce(c.club_scope, p.club_scope, 'pohuwato_member'),
    coalesce(c.origin_region, p.origin_region, 'Kab. Pohuwato'),
    p.created_at
  from public.profiles p
  left join auth.users u on u.id = p.id
  left join public.clubs c on c.id = p.club_id
  where p.role = 'club_admin'::public.app_role
     or 'club_admin'::public.app_role = any(p.roles)
  order by
    case p.account_status when 'pending' then 0 when 'rejected' then 1 else 2 end,
    p.created_at desc;
end;
$$;

grant execute on function public.admin_list_pb_accounts() to authenticated;

-- 7c. Perbarui admin_delete_user agar cek super admin terakhir di array roles
create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_target_super boolean;
begin
  if not public.is_super_admin() then
    raise exception 'Hanya super admin yang dapat menghapus akun pengguna';
  end if;

  if p_user_id = (select auth.uid()) then
    raise exception 'Anda tidak dapat menghapus akun Anda sendiri';
  end if;

  select (role = 'super_admin'::public.app_role or 'super_admin'::public.app_role = any(roles))
  into v_is_target_super
  from public.profiles
  where id = p_user_id;

  if coalesce(v_is_target_super, false)
     and (
       select count(*)
       from public.profiles
       where role = 'super_admin'::public.app_role
          or 'super_admin'::public.app_role = any(roles)
     ) <= 1 then
    raise exception 'Tidak dapat menghapus super admin terakhir';
  end if;

  delete from auth.users where id = p_user_id;
  if not found then
    raise exception 'Akun pengguna tidak ditemukan';
  end if;
end;
$$;

-- 7d. RPC Super Admin: Atur Multi-Role pengguna secara atomik
create or replace function public.admin_set_user_roles(
  p_user_id uuid,
  p_roles public.app_role[],
  p_primary_role public.app_role default null
)
returns public.app_role[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean public.app_role[];
  v_primary public.app_role;
begin
  if not public.is_super_admin() then
    raise exception 'Hanya super admin yang dapat mengatur multi-role pengguna';
  end if;

  if p_roles is null or array_length(p_roles, 1) is null then
    raise exception 'Minimal 1 peran wajib dipilih';
  end if;

  select array_agg(r order by first_ord)
  into v_clean
  from (
    select r, min(ord) as first_ord
    from unnest(p_roles) with ordinality as t(r, ord)
    where r is not null
    group by r
  ) s;

  if v_clean is null or array_length(v_clean, 1) is null then
    raise exception 'Minimal 1 peran valid wajib dipilih';
  end if;

  v_primary := coalesce(p_primary_role, v_clean[1]);
  if not (v_primary = any(v_clean)) then
    v_primary := v_clean[1];
  end if;

  update public.profiles
  set
    role = v_primary,
    roles = v_clean
  where id = p_user_id;

  if not found then
    raise exception 'Akun pengguna tidak ditemukan';
  end if;

  return v_clean;
end;
$$;

grant execute on function public.admin_set_user_roles(uuid, public.app_role[], public.app_role) to authenticated;

-- 7e. RPC Admin PB (Opsi A): Daftar anggota PB yang punya akun & status Admin PB Pendamping
create or replace function public.club_list_eligible_managers(p_club_id uuid)
returns table (
  user_id uuid,
  athlete_id uuid,
  full_name text,
  email text,
  avatar_url text,
  pbsi_id text,
  is_primary_admin boolean,
  is_manager boolean,
  position_label text,
  assigned_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club public.clubs%rowtype;
begin
  if not public.manages_club(p_club_id) then
    raise exception 'Anda tidak memiliki akses mengelola pengurus PB ini';
  end if;

  select * into v_club from public.clubs where id = p_club_id;
  if not found then
    raise exception 'Data PB tidak ditemukan';
  end if;

  return query
  with candidate_users as (
    select
      a.user_id,
      a.id as athlete_id,
      a.full_name as athlete_name,
      a.pbsi_id
    from public.athletes a
    where a.club_id = p_club_id
      and a.user_id is not null
    union
    select
      cm.user_id,
      null::uuid as athlete_id,
      null::text as athlete_name,
      null::text as pbsi_id
    from public.club_managers cm
    where cm.club_id = p_club_id
  ),
  dedup as (
    select
      cu.user_id,
      max(cu.athlete_id::text)::uuid as athlete_id,
      max(cu.athlete_name) as athlete_name,
      max(cu.pbsi_id) as pbsi_id
    from candidate_users cu
    group by cu.user_id
  )
  select
    d.user_id,
    d.athlete_id,
    coalesce(nullif(trim(p.full_name), ''), d.athlete_name, u.email::text) as full_name,
    u.email::text as email,
    p.avatar_url,
    d.pbsi_id,
    (v_club.admin_user_id = d.user_id) as is_primary_admin,
    (cm.id is not null) as is_manager,
    cm.position_label,
    cm.created_at as assigned_at
  from dedup d
  join public.profiles p on p.id = d.user_id
  left join auth.users u on u.id = d.user_id
  left join public.club_managers cm on cm.club_id = p_club_id and cm.user_id = d.user_id
  order by
    (v_club.admin_user_id = d.user_id) desc,
    (cm.id is not null) desc,
    coalesce(nullif(trim(p.full_name), ''), d.athlete_name) asc;
end;
$$;

grant execute on function public.club_list_eligible_managers(uuid) to authenticated;

-- 7f. RPC Admin PB Utama / Super Admin: Tunjuk Admin PB Pendamping (maks 5 per PB)
create or replace function public.club_admin_assign_manager(
  p_club_id uuid,
  p_user_id uuid,
  p_position_label text default 'Admin PB Pendamping'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_club public.clubs%rowtype;
  v_is_super boolean;
  v_existing_count integer;
  v_label text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Silakan login terlebih dahulu';
  end if;

  select * into v_club from public.clubs where id = p_club_id;
  if not found then
    raise exception 'Data PB tidak ditemukan';
  end if;

  v_is_super := public.is_super_admin();
  if not v_is_super and v_club.admin_user_id is distinct from v_uid then
    raise exception 'Hanya Admin PB Utama atau Admin Pengkab yang dapat menunjuk Admin PB Pendamping';
  end if;

  if p_user_id = v_club.admin_user_id then
    raise exception 'Akun tersebut sudah menjadi Admin PB Utama';
  end if;

  if not v_is_super then
    if not exists (
      select 1 from public.athletes a
      where a.club_id = p_club_id and a.user_id = p_user_id
    ) then
      raise exception 'Hanya atlet/anggota PB yang sudah menautkan akun di PB ini yang dapat ditunjuk sebagai Admin PB Pendamping';
    end if;
  end if;

  select count(*) into v_existing_count
  from public.club_managers
  where club_id = p_club_id and user_id <> p_user_id;

  if v_existing_count >= 5 then
    raise exception 'Maksimal 5 Admin PB Pendamping per PB';
  end if;

  v_label := coalesce(nullif(trim(p_position_label), ''), 'Admin PB Pendamping');

  insert into public.club_managers (club_id, user_id, position_label, assigned_by)
  values (p_club_id, p_user_id, v_label, v_uid)
  on conflict (club_id, user_id) do update
    set position_label = excluded.position_label,
        assigned_by = excluded.assigned_by;

  perform set_config('app.allow_role_sync', 'on', true);

  update public.profiles
  set
    roles = case
      when 'club_admin'::public.app_role = any(roles) then roles
      else array_append(roles, 'club_admin'::public.app_role)
    end,
    club_id = coalesce(club_id, v_club.id),
    club_name = coalesce(club_name, v_club.name),
    club_scope = coalesce(club_scope, v_club.club_scope),
    origin_region = coalesce(origin_region, v_club.origin_region)
  where id = p_user_id;
end;
$$;

grant execute on function public.club_admin_assign_manager(uuid, uuid, text) to authenticated;

-- 7g. RPC Admin PB Utama / Super Admin: Cabut Admin PB Pendamping
create or replace function public.club_admin_remove_manager(
  p_club_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_club public.clubs%rowtype;
  v_is_super boolean;
  v_still_admin boolean;
  v_next_roles public.app_role[];
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Silakan login terlebih dahulu';
  end if;

  select * into v_club from public.clubs where id = p_club_id;
  if not found then
    raise exception 'Data PB tidak ditemukan';
  end if;

  v_is_super := public.is_super_admin();
  if not v_is_super and v_club.admin_user_id is distinct from v_uid then
    raise exception 'Hanya Admin PB Utama atau Admin Pengkab yang dapat mencabut Admin PB Pendamping';
  end if;

  delete from public.club_managers
  where club_id = p_club_id and user_id = p_user_id;

  -- Cek apakah user ini masih mengelola PB lain (sebagai admin utama atau pendamping)
  select (
    exists (select 1 from public.clubs c where c.admin_user_id = p_user_id)
    or exists (select 1 from public.club_managers cm where cm.user_id = p_user_id)
  ) into v_still_admin;

  if not v_still_admin then
    perform set_config('app.allow_role_sync', 'on', true);

    select array_remove(roles, 'club_admin'::public.app_role)
    into v_next_roles
    from public.profiles
    where id = p_user_id;

    if v_next_roles is null or array_length(v_next_roles, 1) is null then
      v_next_roles := array['athlete'::public.app_role];
    end if;

    update public.profiles
    set
      roles = v_next_roles,
      role = case
        when role = 'club_admin'::public.app_role then v_next_roles[1]
        else role
      end
    where id = p_user_id;
  end if;
end;
$$;

grant execute on function public.club_admin_remove_manager(uuid, uuid) to authenticated;

-- =====================================================================
-- 8. PERBARUI handle_new_user AGAR MENGISI roles = array[v_role]
-- =====================================================================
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
  v_club_scope text;
  v_raw_scope text;
  v_origin_region text;
  v_club_name text;
  v_club_pbsi_id text;
  v_club_logo_url text;
  v_full_name text;
  v_phone text;
  v_club_id uuid;
begin
  v_account_type := coalesce(new.raw_user_meta_data ->> 'account_type', 'athlete');
  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));
  v_phone := nullif(trim(new.raw_user_meta_data ->> 'phone'), '');
  v_club_name := nullif(trim(new.raw_user_meta_data ->> 'club_name'), '');
  v_club_pbsi_id := nullif(trim(new.raw_user_meta_data ->> 'club_pbsi_id'), '');
  v_club_logo_url := nullif(trim(new.raw_user_meta_data ->> 'club_logo_url'), '');

  if v_account_type = 'club_admin' then
    v_role := 'club_admin'::public.app_role;
    v_status := 'pending';
    v_raw_scope := coalesce(new.raw_user_meta_data ->> 'club_scope', 'pohuwato_non_member');
    v_club_scope := case
      when v_raw_scope in ('pohuwato_member', 'pohuwato_non_member', 'external_guest')
        then v_raw_scope
      else 'pohuwato_non_member'
    end;
    v_origin_region := coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'origin_region'), ''),
      case when v_club_scope = 'external_guest' then 'Luar Pohuwato' else 'Kab. Pohuwato' end
    );
  else
    v_role := 'athlete'::public.app_role;
    v_status := 'approved';
    v_club_scope := 'pohuwato_member';
    v_origin_region := 'Kab. Pohuwato';
  end if;

  insert into public.profiles (
    id,
    full_name,
    role,
    roles,
    phone,
    club_name,
    club_pbsi_id,
    club_logo_url,
    avatar_url,
    account_status,
    club_scope,
    origin_region
  )
  values (
    new.id,
    v_full_name,
    v_role,
    array[v_role],
    v_phone,
    v_club_name,
    v_club_pbsi_id,
    v_club_logo_url,
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    v_status,
    v_club_scope,
    v_origin_region
  )
  on conflict (id) do nothing;

  if v_role = 'club_admin'::public.app_role and v_club_name is not null then
    select c.id into v_club_id
    from public.clubs c
    where lower(trim(c.name)) = lower(trim(v_club_name))
    limit 1;

    if v_club_id is null then
      insert into public.clubs (
        name,
        pbsi_id,
        logo_url,
        official_name,
        phone,
        status,
        club_scope,
        origin_region,
        admin_user_id,
        created_by
      )
      values (
        v_club_name,
        v_club_pbsi_id,
        v_club_logo_url,
        v_full_name,
        v_phone,
        'pending',
        v_club_scope,
        v_origin_region,
        new.id,
        new.id
      )
      returning id into v_club_id;
    end if;

    if v_club_id is not null then
      update public.profiles
      set club_id = v_club_id
      where id = new.id and club_id is null;
    end if;
  end if;

  return new;
end;
$$;
