import { requireRole } from '@/utils/auth'
import ManageMatchesClient from '@/components/ManageMatchesClient'

export default async function TournamentAdminMatchesPage() {
  const session = await requireRole('tournament_admin')

  return (
    <ManageMatchesClient
      backHref="/dashboard/tournament-admin"
      userId={session.userId}
      isSuperAdmin={false}
    />
  )
}
