# SMASH Tournament

Aplikasi manajemen turnamen badminton. Stack: Next.js 16 (App Router), React 19,
TypeScript, Tailwind CSS 4, Supabase (Auth + Postgres + RLS).

## Menjalankan

```bash
npm install
cp .env.example .env.local   # isi URL dan anon key Supabase
npm run dev
```

## Setup database

Project ini sudah terhubung ke Supabase lewat Supabase CLI.

```bash
supabase login
supabase link --project-ref <ref>
supabase db push       # terapkan migration yang belum dijalankan
```

Skema yang sudah ada di database didokumentasikan sebagai baseline di
`supabase/migrations/20260929000000_rls_baseline.sql`. **Migration tersebut
belum pernah dijalankan** — RLS di database masih nonaktif sampai Anda
menjalankan `supabase db push`.

Setelah itu, jadikan akun pertama Anda super admin (RLS prohibits aplikasi
mengubah role sendiri):

```sql
update public.profiles set role = 'super_admin' where id = '<user-id>';
```

Setelah mengubah skema di Dashboard, regenerate tipe:

```bash
supabase gen types typescript --linked > utils/database.types.ts
```

Perintah itu di Windows menulis UTF-16. Konversi dulu kalau ESLint mengeluh
"File appears to be binary":

```powershell
$c = [System.IO.File]::ReadAllText('utils/database.types.ts', [System.Text.Encoding]::Unicode)
[System.IO.File]::WriteAllText('utils/database.types.ts', $c, (New-Object System.Text.UTF8Encoding($false)))
```

## Struktur auth

| File | Peran |
| --- | --- |
| `proxy.ts` | Refresh session Supabase + blokir `/dashboard` untuk anonim. Otorisasi role **tidak** diputuskan di sini. |
| `utils/auth.ts` | `getSession()` dan `requireRole()`. Pemetaan role ke route didefinisikan di satu tempat. |
| `app/dashboard/*/page.tsx` | Setiap dashboard memanggil `requireRole()` di server, sehingga proteksi berlaku untuk semua sub-route di bawahnya. |
| Row Level Security | **Lapisan keamanan yang sesungguhnya.** Kode frontend bukan pengaman: kueri langsung ke Supabase dari browser tunduk pada policy yang sama. |

Dua aturan yang tidak boleh dilanggar saat menambah kode:

1. Role yang tidak ditemukan **tidak pernah** dinaikkan ke `super_admin`. Default
   selalu `athlete` (lihat `utils/auth.ts`).
2. Penulisan data dari browser harus tetap terlingkupi policy RLS. Kalau
   sebuah policy terasa merepotkan, perbaiki policy-nya — jangan membuka
   jalan bypass di sisi klien.

## Perintah

```bash
npm run dev         # server pengembangan (Turbopack)
npm run build       # build produksi
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
```

## Struktur

```
app/                  route App Router
  login/              entry point
  dashboard/          satu folder per role, dilindungi requireRole()
components/           komponen React lintas route
utils/
  auth.ts             session + penjaga role (server)
  database.types.ts   tipe Postgres hasil generate, jangan diedit manual
  supabase/           client.ts (browser), server.ts (server), client untuk SSR
supabase/migrations/  skema + RLS
proxy.ts              refresh session sebelum render
```

## Langkah Berikutnya

Tabel `matches` sudah ada di skema tetapi belum ada UI-nya. Yang belum
dibangun: generate bracket, penjadwalan court, input skor langsung, dan
halaman penonton publik.
