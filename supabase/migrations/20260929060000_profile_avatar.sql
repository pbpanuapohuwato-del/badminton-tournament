-- Tambah kolom avatar_url pada tabel profiles untuk foto profil akun
alter table public.profiles
  add column if not exists avatar_url text;
