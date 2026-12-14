import { requireRole } from '@/utils/auth'
import ManageTournamentsClient from '@/components/ManageTournamentsClient'

export default async function TournamentAdminTournamentsPage() {
  const session = await requireRole('tournament_admin')

  return (
    <ManageTournamentsClient
      backHref="/dashboard/tournament-admin"
      userId={session.userId}
      isSuperAdmin={false}
    />
  )
}
