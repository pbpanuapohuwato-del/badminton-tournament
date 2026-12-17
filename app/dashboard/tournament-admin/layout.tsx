import { requireRole } from '@/utils/auth'
import DashboardShell, { type NavItem } from '@/components/DashboardShell'

const TOURNAMENT_ADMIN_NAV: NavItem[] = [
  {
    href: '/dashboard/tournament-admin',
    label: 'Beranda',
    icon: 'home',
    primaryMobile: true,
  },
  {
    href: '/dashboard/tournament-admin/tournaments',
    label: 'Turnamen Saya',
    shortLabel: 'Turnamen',
    icon: 'trophy',
    primaryMobile: true,
  },
  {
    href: '/dashboard/tournament-admin/categories',
    label: 'Kelola Kategori',
    shortLabel: 'Kategori',
    icon: 'grid',
  },
  {
    href: '/dashboard/tournament-admin/participants',
    label: 'Pendaftaran & Verifikasi',
    shortLabel: 'Peserta',
    icon: 'users',
  },
  {
    href: '/dashboard/tournament-admin/matches',
    label: 'Bagan, Jadwal & Skor',
    shortLabel: 'Pertandingan',
    icon: 'swords',
    primaryMobile: true,
  },
]

export default async function TournamentAdminLayout({
  children,
}: LayoutProps<'/dashboard/tournament-admin'>) {
  const session = await requireRole('tournament_admin')

  return (
    <DashboardShell
      roleLabel="Admin Turnamen"
      currentRole="tournament_admin"
      roles={session.roles}
      email={session.email}
      items={TOURNAMENT_ADMIN_NAV}
    >
      {children}
    </DashboardShell>
  )
}
