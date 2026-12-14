-- Menambahkan nilai 'team' (beregu) pada enum category_type.
-- Dipisah ke file migration tersendiri karena PostgreSQL melarang penggunaan
-- nilai enum baru pada transaksi yang sama dengan ALTER TYPE ... ADD VALUE.
alter type public.category_type add value if not exists 'team';
