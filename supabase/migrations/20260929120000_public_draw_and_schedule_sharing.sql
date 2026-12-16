-- Tahap 10: Publikasi (Share Publik) Bagan (Draw) & Jadwal Pertandingan per Turnamen
-- Admin Turnamen atau Super Admin dapat mengaktifkan/menonaktifkan tampilnya Bagan
-- dan Jadwal Pertandingan secara terpisah di halaman publik turnamen.

-- 1. Tambah flag publikasi pada tabel tournaments (default false agar draft tetap privat)
alter table public.tournaments
  add column if not exists is_draw_published boolean not null default false,
  add column if not exists is_schedule_published boolean not null default false;

-- 2. Tambahkan kolom seed pada public_verified_participants agar penanda unggulan [1/8]
--    tampil akurat di Bagan Publik (tetap tanpa mengekspos NIK, KTP, atau tgl lahir)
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
  r.created_at,
  r.seed
from public.registrations r
join public.categories c on c.id = r.category_id
left join public.athletes a1 on a1.id = r.athlete_1_id
left join public.athletes a2 on a2.id = r.athlete_2_id
where r.status = 'verified'::public.registration_status;

grant select on public.public_verified_participants to anon, authenticated;

-- 3. View publik aman untuk pertandingan (HANYA tampil jika Bagan ATAU Jadwal sudah di-share publik)
create or replace view public.public_tournament_matches as
select
  m.id,
  c.tournament_id,
  m.category_id,
  m.group_id,
  m.stage,
  m.round,
  m.round_number,
  m.match_number,
  m.next_match_id,
  m.next_slot,
  m.player_1_reg_id,
  m.player_2_reg_id,
  m.winner_reg_id,
  m.is_bye,
  m.court_name,
  m.scheduled_time,
  m.status,
  m.score,
  m.score_detail,
  m.created_at
from public.matches m
join public.categories c on c.id = m.category_id
join public.tournaments t on t.id = c.tournament_id
where t.is_draw_published = true or t.is_schedule_published = true;

grant select on public.public_tournament_matches to anon, authenticated;

-- 4. View publik aman untuk grup/pool & anggota grup (HANYA tampil jika Bagan sudah di-share publik)
create or replace view public.public_tournament_groups as
select
  g.id,
  c.tournament_id,
  g.category_id,
  g.name,
  g.group_order,
  g.created_at
from public.groups g
join public.categories c on c.id = g.category_id
join public.tournaments t on t.id = c.tournament_id
where t.is_draw_published = true;

grant select on public.public_tournament_groups to anon, authenticated;

create or replace view public.public_tournament_group_members as
select
  gm.id,
  c.tournament_id,
  gm.group_id,
  gm.registration_id,
  gm.seed,
  gm.created_at
from public.group_members gm
join public.groups g on g.id = gm.group_id
join public.categories c on c.id = g.category_id
join public.tournaments t on t.id = c.tournament_id
where t.is_draw_published = true;

grant select on public.public_tournament_group_members to anon, authenticated;
