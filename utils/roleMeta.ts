import type { AppRole } from '@/utils/database.types'

export const ACTIVE_ROLE_COOKIE = 'bp_active_role'

export const ALL_APP_ROLES: readonly AppRole[] = [
  'super_admin',
  'tournament_admin',
  'club_admin',
  'referee',
  'athlete',
]

export const DASHBOARD_BY_ROLE: Record<AppRole, string> = {
  super_admin: '/dashboard/super-admin',
  tournament_admin: '/dashboard/tournament-admin',
  club_admin: '/dashboard/club-admin',
  athlete: '/dashboard/athlete',
  referee: '/dashboard/referee',
}

export type RoleMeta = {
  role: AppRole
  label: string
  shortLabel: string
  icon: string
  description: string
  badgeClass: string
  cardAccentClass: string
  href: string
}

export const ROLE_META: Record<AppRole, RoleMeta> = {
  super_admin: {
    role: 'super_admin',
    label: 'Super Admin / PBSI',
    shortLabel: 'Super Admin',
    icon: '🏛️',
    description: 'Kendali penuh turnamen, PB, master atlet, pengguna & pengaturan aplikasi.',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    cardAccentClass: 'border-purple-500/40 hover:border-purple-400 hover:bg-purple-500/10',
    href: '/dashboard/super-admin',
  },
  tournament_admin: {
    role: 'tournament_admin',
    label: 'Admin Turnamen',
    shortLabel: 'Panitia',
    icon: '🏆',
    description: 'Kelola turnamen yang ditugaskan, verifikasi peserta, draw & jadwal.',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    cardAccentClass: 'border-indigo-500/40 hover:border-indigo-400 hover:bg-indigo-500/10',
    href: '/dashboard/tournament-admin',
  },
  club_admin: {
    role: 'club_admin',
    label: 'Admin PB / Klub',
    shortLabel: 'Admin PB',
    icon: '🏢',
    description: 'Kelola daftar atlet PB, daftarkan peserta turnamen & pantau jadwal.',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    cardAccentClass: 'border-emerald-500/40 hover:border-emerald-400 hover:bg-emerald-500/10',
    href: '/dashboard/club-admin',
  },
  referee: {
    role: 'referee',
    label: 'Wasit / Umpire',
    shortLabel: 'Wasit',
    icon: '⚖️',
    description: 'Pimpin pertandingan yang ditugaskan & kendalikan live score lapangan.',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    cardAccentClass: 'border-amber-500/40 hover:border-amber-400 hover:bg-amber-500/10',
    href: '/dashboard/referee',
  },
  athlete: {
    role: 'athlete',
    label: 'Atlet',
    shortLabel: 'Atlet',
    icon: '🏸',
    description: 'Lihat profil atlet pribadi, turnamen dibuka, pendaftaran & jadwal tanding.',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    cardAccentClass: 'border-sky-500/40 hover:border-sky-400 hover:bg-sky-500/10',
    href: '/dashboard/athlete',
  },
}

export function normalizeAppRoles(
  primaryRole: string | null | undefined,
  rawRoles: readonly (string | null | undefined)[] | null | undefined
): AppRole[] {
  const seen = new Set<AppRole>()
  const result: AppRole[] = []

  const addIfValid = (v: string | null | undefined) => {
    if (v && ALL_APP_ROLES.includes(v as AppRole)) {
      const r = v as AppRole
      if (!seen.has(r)) {
        seen.add(r)
        result.push(r)
      }
    }
  }

  for (const r of rawRoles ?? []) {
    addIfValid(r)
  }
  addIfValid(primaryRole)

  if (result.length === 0) {
    return ['athlete']
  }

  // Urutkan konsisten berdasarkan urutan standar ALL_APP_ROLES
  return ALL_APP_ROLES.filter((r) => seen.has(r))
}

export function setActiveRoleCookieClient(role: AppRole | null) {
  if (typeof document === 'undefined') return
  if (!role) {
    document.cookie = `${ACTIVE_ROLE_COOKIE}=; path=/; max-age=0; SameSite=Lax`
    return
  }
  // 30 hari, hanya sebagai preferensi tampilan (otorisasi tetap dicek di server terhadap profiles.roles)
  document.cookie = `${ACTIVE_ROLE_COOKIE}=${encodeURIComponent(role)}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax`
}
