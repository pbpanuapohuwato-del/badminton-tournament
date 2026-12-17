-- Fase 2B: Penyempurnaan Portal & Integrasi 2 Arah
-- 1. Kolom portal_app_url pada app_settings untuk navigasi 2 arah dari Badminton Planner
-- 2. RPC publik get_pohuwato_rankings() untuk klasemen / peringkat otomatis atlet & PB
-- 3. RPC publik public_verify_athlete_card(uuid) untuk verifikasi QR Code e-KTA Atlet

-- 1. Tautan 2 arah ke Portal Pengkab PBSI Pohuwato
alter table public.app_settings
  add column if not exists portal_app_url text default 'https://pbsi-pohuwato-portal.vercel.app';

-- 2. RPC Peringkat / Klasemen Otomatis Atlet PBSI Pohuwato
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
    -- Pemenang pertandingan
    select
      fm.match_id,
      fm.tournament_id,
      fm.winner_reg_id as reg_id,
      1 as is_win,
      case
        when lower(trim(fm.round)) in ('final', 'f', 'babak final') then 1
        else 0
      end as is_title,
      0 as is_runner_up,
      0 as is_semifinal,
      case
        when lower(trim(fm.round)) in ('final', 'f', 'babak final') then 1050
        else 50
      end as pts
    from finished_matches fm

    union all

    -- Kalah di pertandingan (mendapat poin podium jika kalah di Final / Semifinal / Perempat Final)
    select
      fm.match_id,
      fm.tournament_id,
      case
        when fm.winner_reg_id = fm.player_1_reg_id then fm.player_2_reg_id
        else fm.player_1_reg_id
      end as reg_id,
      0 as is_win,
      0 as is_title,
      case
        when lower(trim(fm.round)) in ('final', 'f', 'babak final') then 1
        else 0
      end as is_runner_up,
      case
        when lower(trim(fm.round)) like '%semi%' or lower(trim(fm.round)) = 'sf' then 1
        else 0
      end as is_semifinal,
      case
        when lower(trim(fm.round)) in ('final', 'f', 'babak final') then 700
        when lower(trim(fm.round)) like '%semi%' or lower(trim(fm.round)) = 'sf' then 450
        when lower(trim(fm.round)) like '%quarter%'
          or lower(trim(fm.round)) like '%perempat%'
          or lower(trim(fm.round)) = 'qf' then 250
        else 15
      end as pts
    from finished_matches fm
    where (
      case
        when fm.winner_reg_id = fm.player_1_reg_id then fm.player_2_reg_id
        else fm.player_1_reg_id
      end
    ) is not null
  ),
  athlete_events as (
    -- Pemain 1
    select
      r.athlete_1_id as athlete_id,
      ro.match_id,
      ro.tournament_id,
      ro.is_win,
      ro.is_title,
      ro.is_runner_up,
      ro.is_semifinal,
      ro.pts
    from reg_outcomes ro
    join public.registrations r on r.id = ro.reg_id
    where r.athlete_1_id is not null

    union all

    -- Pemain 2 (untuk nomor ganda)
    select
      r.athlete_2_id as athlete_id,
      ro.match_id,
      ro.tournament_id,
      ro.is_win,
      ro.is_title,
      ro.is_runner_up,
      ro.is_semifinal,
      ro.pts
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
  order by agg.total_points desc, agg.titles_count desc, agg.matches_won desc, a.full_name asc;
$$;

grant execute on function public.get_pohuwato_rankings() to anon, authenticated;

-- 3. RPC Verifikasi Publik e-KTA Atlet (aman untuk scan QR Code)
create or replace function public.public_verify_athlete_card(p_athlete_id uuid)
returns table (
  athlete_id uuid,
  full_name text,
  nickname text,
  gender public.gender,
  birth_place text,
  birth_year integer,
  pbsi_id text,
  club_id uuid,
  club_name text,
  club_logo_url text,
  club_district text,
  photo_url text,
  is_account_linked boolean,
  registered_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.id as athlete_id,
    a.full_name,
    a.nickname,
    a.gender,
    a.birth_place,
    extract(year from a.birth_date)::integer as birth_year,
    a.pbsi_id,
    a.club_id,
    coalesce(c.name, a.club_name) as club_name,
    c.logo_url as club_logo_url,
    c.district as club_district,
    a.photo_url,
    (a.user_id is not null) as is_account_linked,
    a.created_at as registered_at
  from public.athletes a
  left join public.clubs c on c.id = a.club_id
  where a.id = p_athlete_id
  limit 1;
$$;

grant execute on function public.public_verify_athlete_card(uuid) to anon, authenticated;
