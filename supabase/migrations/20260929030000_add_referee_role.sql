-- Menambahkan nilai 'referee' (Wasit) pada enum app_role.
alter type public.app_role add value if not exists 'referee';
