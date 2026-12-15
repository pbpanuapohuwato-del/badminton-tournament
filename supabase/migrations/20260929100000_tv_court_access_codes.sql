-- Tahap 8: Sistem Kode Akses Layar TV per Turnamen, Gedung (Venue), dan Lapangan.
-- Hanya Super Admin & Admin Turnamen (panitia turnamen terkait) yang dapat membuat/melihat kode.
-- Layar TV memverifikasi kode melalui RPC `verify_tv_court_code` tanpa mengekspos daftar kode lain.

create table if not exists public.tv_court_displays (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  venue_name text not null,
  court_name text not null,
  access_code text not null,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tv_court_displays_code_not_blank check (length(trim(access_code)) >= 4)
);

-- Indeks unik case-insensitive pada access_code & kombinasi (tournament, venue, court)
create unique index if not exists idx_tv_court_displays_access_code_unique
  on public.tv_court_displays (upper(trim(access_code)));

create unique index if not exists idx_tv_court_displays_slot_unique
  on public.tv_court_displays (tournament_id, lower(trim(venue_name)), lower(trim(court_name)));

create index if not exists idx_tv_court_displays_tournament
  on public.tv_court_displays (tournament_id);

-- RLS ketat: HANYA Super Admin & Admin Turnamen pengelola turnamen tersebut
alter table public.tv_court_displays enable row level security;

drop policy if exists tv_court_displays_select_manager on public.tv_court_displays;
create policy tv_court_displays_select_manager on public.tv_court_displays
  for select using (public.manages_tournament(tournament_id));

drop policy if exists tv_court_displays_insert_manager on public.tv_court_displays;
create policy tv_court_displays_insert_manager on public.tv_court_displays
  for insert with check (public.manages_tournament(tournament_id));

drop policy if exists tv_court_displays_update_manager on public.tv_court_displays;
create policy tv_court_displays_update_manager on public.tv_court_displays
  for update using (public.manages_tournament(tournament_id))
  with check (public.manages_tournament(tournament_id));

drop policy if exists tv_court_displays_delete_manager on public.tv_court_displays;
create policy tv_court_displays_delete_manager on public.tv_court_displays
  for delete using (public.manages_tournament(tournament_id));

-- RPC aman untuk layar TV (bisa dipanggil anon/authenticated) agar hanya mengembalikan 1 baris
-- yang persis cocok dengan kode yang dimasukkan, tanpa membocorkan kode lapangan lain.
create or replace function public.verify_tv_court_code(p_code text)
returns table (
  display_id uuid,
  tournament_id uuid,
  tournament_title text,
  venue_name text,
  court_name text,
  access_code text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    d.id as display_id,
    d.tournament_id,
    t.title as tournament_title,
    d.venue_name,
    d.court_name,
    d.access_code
  from public.tv_court_displays d
  join public.tournaments t on t.id = d.tournament_id
  where d.is_active = true
    and upper(trim(d.access_code)) = upper(trim(coalesce(p_code, '')))
  limit 1;
$$;

grant execute on function public.verify_tv_court_code(text) to anon, authenticated;
