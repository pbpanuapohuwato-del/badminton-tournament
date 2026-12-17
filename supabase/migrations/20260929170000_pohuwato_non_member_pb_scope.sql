-- Penyempurnaan 3 Klasifikasi PB:
--   1. 'pohuwato_member'     : PB Anggota Resmi Pengkab PBSI Pohuwato (wajib disahkan Pengkab / Super Admin)
--   2. 'pohuwato_non_member' : PB Lokal Domisili Pohuwato (Non-Anggota / Komunitas, belum/tidak bergabung PBSI)
--   3. 'external_guest'      : PB Tamu / Luar Daerah (khusus turnamen Open)
-- serta 3 Cakupan Kategori Turnamen:
--   1. 'open'                  : Semua PB (Anggota PBSI, Lokal Non-Anggota, PB Tamu Luar Daerah)
--   2. 'pohuwato_only'         : Lokal Domisili Pohuwato (Anggota PBSI + Lokal Non-Anggota)
--   3. 'pohuwato_members_only' : Khusus PB Anggota Resmi PBSI Pohuwato yang sudah disahkan Pengkab

-- 1. Perluas check constraint club_scope pada clubs & profiles
alter table public.clubs
  drop constraint if exists clubs_scope_check,
  add constraint clubs_scope_check
    check (club_scope in ('pohuwato_member', 'pohuwato_non_member', 'external_guest'));

alter table public.profiles
  drop constraint if exists profiles_club_scope_check,
  add constraint profiles_club_scope_check
    check (club_scope in ('pohuwato_member', 'pohuwato_non_member', 'external_guest'));

-- 2. Perluas check constraint eligibility_scope pada categories
alter table public.categories
  drop constraint if exists categories_eligibility_scope_check,
  add constraint categories_eligibility_scope_check
    check (eligibility_scope in ('open', 'pohuwato_only', 'pohuwato_members_only'));

-- 3. Perbarui trigger handle_new_user agar mendukung 3 jenis PB dan memastikan
--    tidak ada PB baru yang otomatis aktif sebagai Anggota Resmi Pengkab tanpa pengesahan Super Admin.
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

  -- Siapkan baris di tabel clubs dengan status 'pending' (belum sah sebagai anggota resmi
  -- sampai disahkan oleh Super Admin / Admin Pengkab PBSI Pohuwato).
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

-- 4. Hanya PB Anggota Resmi Pohuwato yang SUDAH AKTIF/DISAHKAN PENGKAB yang punya grup chat internal
create or replace function public.auto_create_club_chat_room()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.club_scope = 'pohuwato_member' and new.status = 'active' then
    insert into public.chat_rooms (name, description, room_type, club_id, is_active)
    values (
      'Grup Internal ' || new.name,
      'Ruang obrolan internal pengurus dan atlet ' || new.name,
      'club',
      new.id,
      true
    )
    on conflict (club_id) where club_id is not null do update
      set name = excluded.name,
          description = excluded.description,
          is_active = true;
  else
    update public.chat_rooms
    set is_active = false
    where club_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists clubs_auto_chat_room on public.clubs;
create trigger clubs_auto_chat_room
  after insert or update of name, club_scope, status on public.clubs
  for each row execute function public.auto_create_club_chat_room();

-- 5. Akses ruang Koordinasi Pengkab & Grup Internal PB hanya untuk PB Anggota Resmi yang sudah aktif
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
            public.current_role() in ('super_admin', 'tournament_admin')
            or (
              public.current_role() = 'club_admin'
              and exists (
                select 1
                from public.profiles p
                join public.clubs c on c.id = p.club_id
                where p.id = (select auth.uid())
                  and c.club_scope = 'pohuwato_member'
                  and c.status = 'active'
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
                c.admin_user_id = (select auth.uid())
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

-- 6. Proteksi RLS Pendaftaran Kategori sesuai 3 cakupan:
--    - 'open'                  : semua akun PB/atlet yang disetujui
--    - 'pohuwato_only'         : PB Anggota PBSI Pohuwato & PB Lokal Non-Anggota (hanya external_guest yang diblokir)
--    - 'pohuwato_members_only' : HANYA PB Anggota Resmi PBSI Pohuwato yang sudah disahkan (status = 'active')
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
          and exists (
            select 1
            from public.profiles p
            left join public.clubs cl on cl.id = p.club_id
            where p.id = (select auth.uid())
              and coalesce(cl.club_scope, p.club_scope, 'pohuwato_non_member') in ('pohuwato_member', 'pohuwato_non_member')
          )
        )
        or (
          c.eligibility_scope = 'pohuwato_members_only'
          and exists (
            select 1
            from public.profiles p
            join public.clubs cl on cl.id = p.club_id
            where p.id = (select auth.uid())
              and cl.club_scope = 'pohuwato_member'
              and cl.status = 'active'
          )
        )
      )
  );
$$;

-- 7. Perbarui public_club_athletes agar menyertakan club_status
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
  a.created_at,
  coalesce(c.club_scope, 'pohuwato_member') as club_scope,
  c.origin_region,
  coalesce(c.status, 'active') as club_status
from public.athletes a
left join public.clubs c on c.id = a.club_id;

grant select on public.public_club_athletes to anon, authenticated;

-- 8. Perbarui get_pohuwato_rankings agar hanya memeringkat atlet dari PB Anggota Resmi yang sudah aktif/disahkan
create or replace function public.get_pohuwato_rankings()
returns table (
  athlete_id uuid,
  full_name text,
  nickname text,
  gender public.gender,
  pbsi_id text,
  club_id uuid,
  club_name text,
  photo_url text,
  total_points integer,
  matches_played integer,
  matches_won integer,
  titles_count integer,
  runner_up_count integer,
  semifinal_count integer,
  tournaments_played integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with finished_matches as (
    select
      m.id as match_id,
      m.round,
      m.player_1_reg_id,
      m.player_2_reg_id,
      m.winner_reg_id,
      c.tournament_id
    from public.matches m
    join public.categories c on c.id = m.category_id
    where m.status = 'finished'::public.match_status
      and coalesce(m.is_bye, false) = false
      and m.winner_reg_id is not null
  ),
  reg_outcomes as (
    select
      fm.match_id,
      fm.tournament_id,
      fm.winner_reg_id as reg_id,
      1 as is_win,
      case when lower(trim(fm.round)) in ('final', 'f', 'babak final') then 1 else 0 end as is_title,
      0 as is_runner_up,
      0 as is_semifinal,
      case when lower(trim(fm.round)) in ('final', 'f', 'babak final') then 1050 else 50 end as pts
    from finished_matches fm
    union all
    select
      fm.match_id,
      fm.tournament_id,
      case when fm.winner_reg_id = fm.player_1_reg_id then fm.player_2_reg_id else fm.player_1_reg_id end as reg_id,
      0 as is_win,
      0 as is_title,
      case when lower(trim(fm.round)) in ('final', 'f', 'babak final') then 1 else 0 end as is_runner_up,
      case when lower(trim(fm.round)) like '%semi%' or lower(trim(fm.round)) = 'sf' then 1 else 0 end as is_semifinal,
      case
        when lower(trim(fm.round)) in ('final', 'f', 'babak final') then 700
        when lower(trim(fm.round)) like '%semi%' or lower(trim(fm.round)) = 'sf' then 450
        when lower(trim(fm.round)) like '%quarter%'
          or lower(trim(fm.round)) like '%perempat%'
          or lower(trim(fm.round)) = 'qf' then 250
        else 15
      end as pts
    from finished_matches fm
    where (case when fm.winner_reg_id = fm.player_1_reg_id then fm.player_2_reg_id else fm.player_1_reg_id end) is not null
  ),
  athlete_events as (
    select r.athlete_1_id as athlete_id, ro.match_id, ro.tournament_id, ro.is_win, ro.is_title, ro.is_runner_up, ro.is_semifinal, ro.pts
    from reg_outcomes ro
    join public.registrations r on r.id = ro.reg_id
    where r.athlete_1_id is not null
    union all
    select r.athlete_2_id as athlete_id, ro.match_id, ro.tournament_id, ro.is_win, ro.is_title, ro.is_runner_up, ro.is_semifinal, ro.pts
    from reg_outcomes ro
    join public.registrations r on r.id = ro.reg_id
    where r.athlete_2_id is not null
  ),
  aggregated as (
    select
      ae.athlete_id,
      sum(ae.pts)::integer as total_points,
      count(distinct ae.match_id)::integer as matches_played,
      sum(ae.is_win)::integer as matches_won,
      sum(ae.is_title)::integer as titles_count,
      sum(ae.is_runner_up)::integer as runner_up_count,
      sum(ae.is_semifinal)::integer as semifinal_count,
      count(distinct ae.tournament_id)::integer as tournaments_played
    from athlete_events ae
    group by ae.athlete_id
  )
  select
    a.id as athlete_id,
    a.full_name,
    a.nickname,
    a.gender,
    a.pbsi_id,
    a.club_id,
    coalesce(c.name, a.club_name) as club_name,
    a.photo_url,
    agg.total_points,
    agg.matches_played,
    agg.matches_won,
    agg.titles_count,
    agg.runner_up_count,
    agg.semifinal_count,
    agg.tournaments_played
  from aggregated agg
  join public.athletes a on a.id = agg.athlete_id
  left join public.clubs c on c.id = a.club_id
  where coalesce(c.club_scope, 'pohuwato_member') = 'pohuwato_member'
    and coalesce(c.status, 'active') = 'active'
  order by agg.total_points desc, agg.titles_count desc, agg.matches_won desc, a.full_name asc;
$$;

grant execute on function public.get_pohuwato_rankings() to anon, authenticated;
