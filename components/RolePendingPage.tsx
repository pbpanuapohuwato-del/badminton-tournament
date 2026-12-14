'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { AppRole } from '@/utils/database.types'

const ROLE_LABEL: Record<AppRole, string> = {
  super_admin: 'Super Admin',
  tournament_admin: 'Admin Turnamen',
  club_admin: 'Admin Klub',
  referee: 'Wasit',
  athlete: 'Atlet',
}

export default function RolePendingPage({ role }: { role: AppRole }) {
  const router = useRouter()
  const supabase = createClient()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
      <div className="w-full max-w-md rounded-xl bg-slate-800 p-8 shadow-2xl border border-slate-700 text-center">
        <h1 className="text-xl font-bold text-white">Dashboard belum tersedia</h1>
        <p className="mt-2 text-sm text-slate-400">
          Akun Anda terdaftar sebagai <strong className="text-slate-200">{ROLE_LABEL[role]}</strong>,
          tetapi dashboard untuk role ini belum dikerjakan.
        </p>
        <p className="mt-4 text-xs text-slate-500">
          Untuk sementara hanya dashboard Super Admin yang bisa diakses.
        </p>
        <button
          onClick={handleLogout}
          className="mt-6 w-full rounded-lg bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition"
        >
          Logout
        </button>
      </div>
    </div>
  )
}
