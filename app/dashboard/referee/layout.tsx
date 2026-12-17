import { requireRole } from '@/utils/auth'
import DashboardShell, { type NavItem } from '@/components/DashboardShell'

const REFEREE_NAV: NavItem[] = [
  {
    href: '/dashboard/referee',
    label: 'Pertandingan Saya',
    shortLabel: 'Tugas',
    icon: 'swords',
    primaryMobile: true,
  },
  {
    href: '/live',
    label: 'Live Score Publik',
    shortLabel: 'Live',
    icon: 'trophy',
    primaryMobile: true,
  },
]

export default async function RefereeLayout({
  children,
}: LayoutProps<'/dashboard/referee'>) {
  const session = await requireRole('referee')

  return (
    <DashboardShell
      roleLabel="Wasit"
      currentRole="referee"
      roles={session.roles}
      email={session.email}
      items={REFEREE_NAV}
    >
      {children}
    </DashboardShell>
  )
}
