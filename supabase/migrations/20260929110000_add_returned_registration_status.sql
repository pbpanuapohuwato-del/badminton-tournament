-- Tambah status 'returned' (Dikembalikan untuk revisi/perbaikan berkas) pada registration_status.
-- Harus berada pada file migrasi terpisah agar nilai enum baru ter-commit sebelum dipakai.
alter type public.registration_status add value if not exists 'returned';
