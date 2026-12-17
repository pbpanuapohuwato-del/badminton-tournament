import { requireRole } from '@/utils/auth'
import DashboardShell, { type NavItem } from '@/components/DashboardShell'

const CLUB_ADMIN_NAV: NavItem[] = [
  {
    href: '/dashboard/club-admin?tab=open',
    label: 'Turnamen Dibuka',
    shortLabel: 'Turnamen',
    icon: 'trophy',
    primaryMobile: true,
  },
  {
    href: '/dashboard/club-admin?tab=my_regs',
    label: 'Pendaftaran Saya',
    shortLabel: 'Pendaftaran',
    icon: 'clipboard',
    primaryMobile: true,
  },
  {
    href: '/dashboard/club-admin?tab=schedule',
    label: 'Jadwal & Bagan',
    shortLabel: 'Jadwal',
    icon: 'calendar',
    primaryMobile: true,
  },
  {
    href: '/dashboard/club-admin?tab=athletes',
    label: 'Atlet Klub Saya',
    shortLabel: 'Atlet',
    icon: 'users',
  },
]

export default async function ClubAdminLayout({
  children,
}: LayoutProps<'/dashboard/club-admin'>) {
  const session = await requireRole('club_admin')

  return (
    <DashboardShell
      roleLabel="Admin PB"
      currentRole="club_admin"
      roles={session.roles}
      email={session.email}
      items={CLUB_ADMIN_NAV}
    >
      {children}
    </DashboardShell>
  )
}
