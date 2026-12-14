-- Pengaturan branding aplikasi (Judul & Logo) yang dikelola Super Admin
create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  app_title text not null default 'BADMINTON PLANNER - PBSI POHUWATO',
  logo_url text,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, app_title, logo_url)
values (1, 'BADMINTON PLANNER - PBSI POHUWATO', null)
on conflict (id) do nothing;

alter table public.app_settings enable row level security;

drop policy if exists app_settings_select_public on public.app_settings;
create policy app_settings_select_public on public.app_settings
  for select using (true);

drop policy if exists app_settings_write_super_admin on public.app_settings;
create policy app_settings_write_super_admin on public.app_settings
  for all using (public.is_super_admin()) with check (public.is_super_admin());
