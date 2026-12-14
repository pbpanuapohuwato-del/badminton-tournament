import { requireRole } from '@/utils/auth'
import ManageCategoriesClient from '@/components/ManageCategoriesClient'

export default async function TournamentAdminCategoriesPage() {
  const session = await requireRole('tournament_admin')

  return (
    <ManageCategoriesClient
      backHref="/dashboard/tournament-admin"
      userId={session.userId}
      isSuperAdmin={false}
    />
  )
}
