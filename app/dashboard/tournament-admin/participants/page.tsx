import { requireRole } from '@/utils/auth'
import ManageRegistrationsClient from '@/components/ManageRegistrationsClient'

export default async function TournamentAdminParticipantsPage() {
  const session = await requireRole('tournament_admin')

  return (
    <ManageRegistrationsClient
      backHref="/dashboard/tournament-admin"
      userId={session.userId}
      isSuperAdmin={false}
    />
  )
}
