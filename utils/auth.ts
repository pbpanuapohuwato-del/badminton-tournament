import { redirect } from 'next/navigation'
import type { AppRole } from '@/utils/database.types'
import { createClient } from '@/utils/supabase/server'

/**
 * Satu-satunya sumber kebenaran pemetaan role -> route.
 * Dipakai login, halaman root, dan seluruh layout dashboard.
 */
export const DASHBOARD_BY_ROLE: Record<AppRole, string> = {
  super_admin: '/dashboard/super-admin',
  tournament_admin: '/dashboard/tournament-admin',
  club_admin: '/dashboard/club-admin',
  athlete: '/dashboard/athlete',
  referee: '/dashboard/referee',
}

export type Session = {
  userId: string
  email: string
  role: AppRole
}

const APP_ROLES: readonly AppRole[] = [
  'super_admin',
  'tournament_admin',
  'club_admin',
  'athlete',
  'referee',
]

/**
 * Kolom `role` disimpan sebagai `text` bebas, jadi nilainya tidak bisa
 * dipercaya begitu saja. Nilai yang tidak dikenal diperlakukan sebagai
 * 'athlete' — bukan pernah dinaikkan.
 */
function toAppRole(value: string | null | undefined): AppRole {
  return APP_ROLES.includes(value as AppRole) ? (value as AppRole) : 'athlete'
}

/**
 * Membaca user + role di server. Role yang tidak dikenal atau tidak ditemukan
 * TIDAK PERNAH dinaikkan ke super_admin: default-nya 'athlete', role paling
 * rendah.
 */
export async function getSession(): Promise<Session | null> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  return {
    userId: user.id,
    email: user.email ?? '',
    role: toAppRole(profile?.role),
  }
}

/**
 * Penjaga route. Wajib dipanggil di server component (layout paling ideal),
 * karena memakai cookies() yang hanya tersedia di server.
 */
export async function requireRole(...allowed: AppRole[]): Promise<Session> {
  const session = await getSession()

  if (!session) redirect('/login')

  if (!allowed.includes(session.role)) {
    redirect(DASHBOARD_BY_ROLE[session.role])
  }

  return session
}
