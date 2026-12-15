-- Tahap 6: Seeding peserta & konfigurasi Draw Wizard (gaya Badminton Tournament Planner)

alter table public.registrations
  add column if not exists seed integer check (seed is null or seed >= 1);

alter table public.categories
  add column if not exists draw_settings jsonb;

-- Perbarui public_live_matches agar BYE di slot atas (player_1_reg_id null) juga tampil 'BYE'
create or replace view public.public_live_matches as
select
  m.id,
  t.id as tournament_id,
  t.title as tournament_title,
  t.status as tournament_status,
  c.id as category_id,
  c.name as category_name,
  c.type as category_type,
  m.stage,
  m.round,
  m.round_number,
  m.match_number,
  m.court_name,
  m.scheduled_time,
  m.status,
  m.is_bye,
  m.score,
  m.score_detail,
  case
    when m.is_bye and m.player_1_reg_id is null then 'BYE'
    when c.type = 'team'::public.category_type then coalesce(r1.team_name, 'TBD')
    when c.type = 'double'::public.category_type and a11.full_name is not null and a12.full_name is not null
      then a11.full_name || ' & ' || a12.full_name
    else coalesce(a11.full_name, 'TBD')
  end as player_1_name,
  case
    when m.is_bye and m.player_2_reg_id is null then 'BYE'
    when c.type = 'team'::public.category_type then coalesce(r2.team_name, 'TBD')
    when c.type = 'double'::public.category_type and a21.full_name is not null and a22.full_name is not null
      then a21.full_name || ' & ' || a22.full_name
    else coalesce(a21.full_name, 'TBD')
  end as player_2_name,
  case
    when m.winner_reg_id is null then null
    when m.winner_reg_id = m.player_1_reg_id then
      case
        when c.type = 'team'::public.category_type then r1.team_name
        when c.type = 'double'::public.category_type and a11.full_name is not null and a12.full_name is not null
          then a11.full_name || ' & ' || a12.full_name
        else a11.full_name
      end
    else
      case
        when c.type = 'team'::public.category_type then r2.team_name
        when c.type = 'double'::public.category_type and a21.full_name is not null and a22.full_name is not null
          then a21.full_name || ' & ' || a22.full_name
        else a21.full_name
      end
  end as winner_name
from public.matches m
join public.categories c on c.id = m.category_id
join public.tournaments t on t.id = c.tournament_id
left join public.registrations r1 on r1.id = m.player_1_reg_id
left join public.athletes a11 on a11.id = r1.athlete_1_id
left join public.athletes a12 on a12.id = r1.athlete_2_id
left join public.registrations r2 on r2.id = m.player_2_reg_id
left join public.athletes a21 on a21.id = r2.athlete_1_id
left join public.athletes a22 on a22.id = r2.athlete_2_id;

grant select on public.public_live_matches to anon, authenticated;
