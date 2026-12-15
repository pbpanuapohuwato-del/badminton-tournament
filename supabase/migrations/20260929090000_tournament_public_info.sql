-- Tahap 7: Informasi Publik & Publikasi Turnamen (5 Pilar: Identitas/Waktu/Maps,
-- Kategori/Sistem, Pendaftaran/Pembayaran/QRIS, Teknis/TM/Hadiah/Shuttlecock,
-- dan Informasi Penonton/HTM/Fasilitas/Live Streaming).

alter table public.tournaments
  add column if not exists public_info jsonb;
