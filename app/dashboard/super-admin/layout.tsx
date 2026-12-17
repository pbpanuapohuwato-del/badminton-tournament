import { requireRole } from '@/utils/auth'
import DashboardShell, { type NavItem } from '@/components/DashboardShell'

const SUPER_ADMIN_NAV: NavItem[] = [
  {
    href: '/dashboard/super-admin',
    label: 'Beranda',
    icon: 'home',
    primaryMobile: true,
  },
  {
    href: '/dashboard/super-admin/tournaments',
    label: 'Kelola Turnamen',
    shortLabel: 'Turnamen',
    icon: 'trophy',
    primaryMobile: true,
  },
  {
    href: '/dashboard/super-admin/categories',
    label: 'Kelola Kategori',
    shortLabel: 'Kategori',
    icon: 'grid',
  },
  {
    href: '/dashboard/super-admin/participants',
    label: 'Pendaftaran & Verifikasi',
    shortLabel: 'Peserta',
    icon: 'users',
  },
  {
    href: '/dashboard/super-admin/matches',
    label: 'Bagan, Jadwal & Skor',
    shortLabel: 'Pertandingan',
    icon: 'swords',
    primaryMobile: true,
  },
  {
    href: '/dashboard/super-admin/clubs',
    label: 'Manajemen PB',
    shortLabel: 'Data PB',
    icon: 'building',
  },
  {
    href: '/dashboard/super-admin/athletes',
    label: 'Manajemen Atlet',
    shortLabel: 'Data Atlet',
    icon: 'user',
  },
  {
    href: '/dashboard/super-admin/users',
    label: 'Kelola Pengguna & Role',
    shortLabel: 'Pengguna',
    icon: 'shield',
  },
  {
    href: '/dashboard/super-admin/settings',
    label: 'Pengaturan Aplikasi',
    shortLabel: 'Aplikasi',
    icon: 'grid',
  },
]

export default async function SuperAdminLayout({
  children,
}: LayoutProps<'/dashboard/super-admin'>) {
  const session = await requireRole('super_admin')

  return (
    <DashboardShell
      roleLabel="Super Admin"
      currentRole="super_admin"
      roles={session.roles}
      email={session.email}
      items={SUPER_ADMIN_NAV}
    >
      {children}
    </DashboardShell>
  )
}
