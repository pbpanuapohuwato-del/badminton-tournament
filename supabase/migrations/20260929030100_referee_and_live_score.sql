-- Tahap 4B: Modul Wasit (referee) + Live Score Realtime Publik.

-- 1. Penetapan wasit pada setiap pertandingan
alter table public.matches
  add column if not exists referee_id uuid references public.profiles (id) on delete set null;

create index if not exists idx_matches_referee on public.matches (referee_id);

-- 2. Trigger otomatis memajukan pemenang ke babak berikut (berfungsi untuk Admin & Wasit)
create or replace function public.advance_match_winner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'finished'::public.match_status
     and new.winner_reg_id is not null
     and new.next_match_id is not null
     and new.next_slot in (1, 2) then
    if new.next_slot = 1 then
      update public.matches
      set player_1_reg_id = new.winner_reg_id
      where id = new.next_match_id;
    else
      update public.matches
      set player_2_reg_id = new.winner_reg_id
      where id = new.next_match_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists matches_advance_winner on public.matches;
create trigger matches_advance_winner
  after update of status, winner_reg_id on public.matches
  for each row execute function public.advance_match_winner();

-- 3. RLS untuk Wasit (hanya bisa update skor/status pertandingan yang ditugaskan kepadanya)
drop policy if exists matches_update_referee on public.matches;
create policy matches_update_referee on public.matches
  for update using (
    public.current_role() = 'referee'
    and referee_id = (select auth.uid())
  )
  with check (
    public.current_role() = 'referee'
    and referee_id = (select auth.uid())
  );

drop policy if exists tie_submatches_update_referee on public.tie_submatches;
create policy tie_submatches_update_referee on public.tie_submatches
  for update using (
    public.current_role() = 'referee'
    and exists (
      select 1 from public.matches m
      where m.id = match_id and m.referee_id = (select auth.uid())
    )
  )
  with check (
    public.current_role() = 'referee'
    and exists (
      select 1 from public.matches m
      where m.id = match_id and m.referee_id = (select auth.uid())
    )
  );

-- 4. View publik yang aman (tidak mengekspos birth_date / phone / email)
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
    when c.type = 'team'::public.category_type then coalesce(r1.team_name, 'TBD')
    when c.type = 'double'::public.category_type and a11.full_name is not null and a12.full_name is not null
      then a11.full_name || ' & ' || a12.full_name
    else coalesce(a11.full_name, 'TBD')
  end as player_1_name,
  case
    when m.is_bye then 'BYE'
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

-- 5. Aktifkan Supabase Realtime pada tabel matches & tie_submatches
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches'
  ) then
    alter publication supabase_realtime add table public.matches;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tie_submatches'
  ) then
    alter publication supabase_realtime add table public.tie_submatches;
  end if;
end $$;
