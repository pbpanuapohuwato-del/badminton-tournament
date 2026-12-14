'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'

const NAV_ITEMS = [
  {
    href: '/dashboard/super-admin/tournaments',
    title: 'Kelola Turnamen',
    description: 'Buat, edit status pendaftaran, dan atur jadwal turnamen.',
  },
  {
    href: '/dashboard/super-admin/categories',
    title: 'Kelola Kategori',
    description: 'Atur nomor tunggal/ganda/beregu dan format gugur atau grup.',
  },
  {
    href: '/dashboard/super-admin/participants',
    title: 'Pendaftaran & Verifikasi',
    description: 'Verifikasi pendaftar mandiri klub/atlet atau input langsung tanpa verifikasi.',
  },
  {
    href: '/dashboard/super-admin/matches',
    title: 'Bagan, Jadwal & Skor',
    description: 'Generate bagan gugur, fase grup/pool, atur lapangan, dan input skor.',
  },
  {
    href: '/dashboard/super-admin/users',
    title: 'Kelola Pengguna & Role',
    description: 'Tetapkan akun sebagai Admin Klub, Admin Turnamen, atau Super Admin.',
  },
]

export default function SuperAdminDashboard({ email }: { email: string }) {
  const router = useRouter()
  const supabase = createClient()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8 bg-slate-800 p-6 rounded-xl border border-slate-700">
          <div>
            <h1 className="text-2xl font-bold">Dashboard Super Admin</h1>
            <p className="text-slate-400 text-sm mt-1">Login sebagai: {email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition"
          >
            Logout
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.href}
              type="button"
              onClick={() => router.push(item.href)}
              className="text-left bg-slate-800 p-6 rounded-xl border border-slate-700 hover:border-indigo-500 hover:bg-slate-700 transition"
            >
              <h3 className="text-lg font-semibold mb-2 text-indigo-400">
                {item.title} →
              </h3>
              <p className="text-slate-400 text-sm">{item.description}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
