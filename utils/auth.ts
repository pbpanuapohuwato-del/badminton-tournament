import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { AppRole } from '@/utils/database.types'
import { createClient } from '@/utils/supabase/server'
import {
  ACTIVE_ROLE_COOKIE,
  ALL_APP_ROLES,
  DASHBOARD_BY_ROLE,
  normalizeAppRoles,
} from '@/utils/roleMeta'

export { DASHBOARD_BY_ROLE }

export type Session = {
  userId: string
  email: string
  /** Peran aktif saat ini (berdasarkan cookie jika valid & dimiliki, atau peran utama). */
  role: AppRole
  /** Peran utama / default pada profiles.role. */
  primaryRole: AppRole
  /** Seluruh peran yang dimiliki akun ini (multi-role). */
  roles: AppRole[]
  fullName: string
  avatarUrl: string | null
  hasExplicitActiveRole: boolean
}

function toAppRole(value: string | null | undefined): AppRole {
  return ALL_APP_ROLES.includes(value as AppRole) ? (value as AppRole) : 'athlete'
}

/**
 * Membaca user + daftar peran (multi-role) di server.
 * Cookie `bp_active_role` hanya dijadikan preferensi jika peran tersebut benar-benar
 * ada di dalam `profiles.roles` pengguna di database (tidak bisa dipalsukan).
 */
export async function getSession(): Promise<Session | null> {
  const [supabase, cookieStore] = await Promise.all([createClient(), cookies()])

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, roles, full_name, avatar_url')
    .eq('id', user.id)
    .maybeSingle()

  const primaryRole = toAppRole(profile?.role)
  const roles = normalizeAppRoles(primaryRole, profile?.roles)
  const cookieRoleRaw = cookieStore.get(ACTIVE_ROLE_COOKIE)?.value
  const hasExplicitActiveRole = Boolean(
    cookieRoleRaw && roles.includes(cookieRoleRaw as AppRole)
  )
  const activeRole: AppRole = hasExplicitActiveRole
    ? (cookieRoleRaw as AppRole)
    : roles.includes(primaryRole)
      ? primaryRole
      : roles[0]

  return {
    userId: user.id,
    email: user.email ?? '',
    role: activeRole,
    primaryRole,
    roles,
    fullName: profile?.full_name ?? user.email ?? 'Pengguna',
    avatarUrl: profile?.avatar_url ?? null,
    hasExplicitActiveRole,
  }
}

/**
 * Penjaga route multi-role. Mengizinkan masuk apabila akun memiliki salah satu
 * peran di `allowed` dalam `session.roles`.
 */
export async function requireRole(...allowed: AppRole[]): Promise<Session> {
  const session = await getSession()

  if (!session) redirect('/login')

  const hasAccess = session.roles.some((r) => allowed.includes(r))
  if (!hasAccess) {
    if (session.roles.length > 1) {
      redirect('/pilih-peran')
    }
    redirect(DASHBOARD_BY_ROLE[session.role])
  }

  return session
}

export function getEntryHrefForSession(session: Session): string {
  if (session.roles.length > 1 && !session.hasExplicitActiveRole) {
    return '/pilih-peran'
  }
  return DASHBOARD_BY_ROLE[session.role]
}
