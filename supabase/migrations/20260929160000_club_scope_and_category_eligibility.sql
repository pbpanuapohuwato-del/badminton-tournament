-- Pemisahan Klasifikasi PB: Anggota Resmi PBSI Pohuwato vs PB Tamu / Luar Daerah
-- serta Pembatasan Kategori Turnamen (Terbuka/Open vs Khusus Lokal Pohuwato).

-- 1. Tambah club_scope & origin_region pada clubs dan profiles
alter table public.clubs
  add column if not exists club_scope text not null default 'pohuwato_member',
  add column if not exists origin_region text default 'Kab. Pohuwato';

alter table public.clubs
  drop constraint if exists clubs_scope_check,
  add constraint clubs_scope_check
    check (club_scope in ('pohuwato_member', 'external_guest'));

create index if not exists idx_clubs_scope_status
  on public.clubs (club_scope, status, name);

alter table public.profiles
  add column if not exists club_scope text not null default 'pohuwato_member',
  add column if not exists origin_region text default 'Kab. Pohuwato';

alter table public.profiles
  drop constraint if exists profiles_club_scope_check,
  add constraint profiles_club_scope_check
    check (club_scope in ('pohuwato_member', 'external_guest'));

-- 2. Tambah eligibility_scope pada categories (Terbuka/Open vs Khusus Lokal Pohuwato)
alter table public.categories
  add column if not exists eligibility_scope text not null default 'open';

alter table public.categories
  drop constraint if exists categories_eligibility_scope_check,
  add constraint categories_eligibility_scope_check
    check (eligibility_scope in ('open', 'pohuwato_only'));

-- 3. Perbarui trigger handle_new_user agar menyimpan club_scope & origin_region
--    serta otomatis menyiapkan baris master PB (pending) saat akun PB mendaftar.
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
    v_club_scope := case
      when coalesce(new.raw_user_meta_data ->> 'club_scope', '') = 'external_guest'
        then 'external_guest'
      else 'pohuwato_member'
    end;
    v_origin_region := coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'origin_region'), ''),
      case when v_club_scope = 'pohuwato_member' then 'Kab. Pohuwato' else 'Luar Pohuwato' end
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

  -- Untuk pendaftar akun PB, siapkan baris di tabel clubs bila belum ada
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

-- 4. Perbarui trigger sync_club_changes agar club_scope & origin_region ikut tersinkron ke profiles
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
      update public.profiles
      set
        club_id = new.id,
        club_name = new.name,
        club_pbsi_id = coalesce(new.pbsi_id, club_pbsi_id),
        club_logo_url = coalesce(new.logo_url, club_logo_url),
        club_scope = new.club_scope,
        origin_region = new.origin_region
      where id = new.admin_user_id;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists clubs_sync_changes on public.clubs;
create trigger clubs_sync_changes
  after update of name, admin_user_id, club_scope, origin_region on public.clubs
  for each row execute function public.sync_club_changes();

-- 5. Hanya PB Anggota Resmi Pohuwato yang otomatis punya grup chat internal Pengkab
create or replace function public.auto_create_club_chat_room()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.club_scope = 'pohuwato_member' then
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
  after insert or update of name, club_scope on public.clubs
  for each row execute function public.auto_create_club_chat_room();

-- 6. Batasi akses ruang chat Koordinasi Pengkab hanya untuk PB Anggota Pohuwato (bukan PB Tamu)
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
                select 1 from public.profiles p
                where p.id = (select auth.uid())
                  and p.club_scope = 'pohuwato_member'
              )
            )
          )
        )
        or (
          r.room_type = 'club'
          and r.club_id is not null
          and (
            exists (
              select 1 from public.clubs c
              where c.id = r.club_id
                and c.club_scope = 'pohuwato_member'
                and c.admin_user_id = (select auth.uid())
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

-- 7. Proteksi RLS Pendaftaran Kategori: PB Tamu hanya bisa mendaftar pada kategori 'open'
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
        or exists (
          select 1
          from public.profiles p
          left join public.clubs cl on cl.id = p.club_id
          where p.id = (select auth.uid())
            and coalesce(cl.club_scope, p.club_scope, 'pohuwato_member') = 'pohuwato_member'
        )
      )
  );
$$;

-- 8. Perbarui public_club_athletes agar menyertakan club_scope & origin_region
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
  c.origin_region
from public.athletes a
left join public.clubs c on c.id = a.club_id;

grant select on public.public_club_athletes to anon, authenticated;

-- 9. Perbarui get_pohuwato_rankings agar khusus memeringkat atlet Anggota PBSI Pohuwato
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
  order by agg.total_points desc, agg.titles_count desc, agg.matches_won desc, a.full_name asc;
$$;

grant execute on function public.get_pohuwato_rankings() to anon, authenticated;

-- 10. Perbarui RPC admin_list_pb_accounts agar menampilkan club_scope & origin_region saat verifikasi PB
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
  if public.current_role() not in ('super_admin', 'tournament_admin') then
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
  order by
    case p.account_status when 'pending' then 0 when 'rejected' then 1 else 2 end,
    p.created_at desc;
end;
$$;

grant execute on function public.admin_list_pb_accounts() to authenticated;
