import { requireRole } from '@/utils/auth'
import TournamentAdminDashboard from '@/components/TournamentAdminDashboard'

export default async function TournamentAdminPage() {
  const session = await requireRole('tournament_admin')

  return <TournamentAdminDashboard email={session.email} />
}
