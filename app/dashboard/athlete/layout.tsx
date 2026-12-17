import { requireRole } from '@/utils/auth'
import DashboardShell, { type NavItem } from '@/components/DashboardShell'

const ATHLETE_NAV: NavItem[] = [
  {
    href: '/dashboard/athlete?tab=open',
    label: 'Turnamen Dibuka',
    shortLabel: 'Turnamen',
    icon: 'trophy',
    primaryMobile: true,
  },
  {
    href: '/dashboard/athlete?tab=my_regs',
    label: 'Pendaftaran Saya',
    shortLabel: 'Pendaftaran',
    icon: 'clipboard',
    primaryMobile: true,
  },
  {
    href: '/dashboard/athlete?tab=schedule',
    label: 'Jadwal & Bagan',
    shortLabel: 'Jadwal',
    icon: 'calendar',
    primaryMobile: true,
  },
  {
    href: '/dashboard/athlete?tab=athletes',
    label: 'Profil Atlet Saya',
    shortLabel: 'Profil',
    icon: 'user',
  },
]

export default async function AthleteLayout({
  children,
}: LayoutProps<'/dashboard/athlete'>) {
  const session = await requireRole('athlete')

  return (
    <DashboardShell
      roleLabel="Atlet"
      currentRole="athlete"
      roles={session.roles}
      email={session.email}
      items={ATHLETE_NAV}
    >
      {children}
    </DashboardShell>
  )
}
