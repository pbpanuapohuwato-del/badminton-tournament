import { requireRole } from '@/utils/auth'
import ManageTournamentsClient from '@/components/ManageTournamentsClient'

export default async function SuperAdminTournamentsPage() {
  const session = await requireRole('super_admin')

  return (
    <ManageTournamentsClient
      backHref="/dashboard/super-admin"
      userId={session.userId}
      isSuperAdmin
    />
  )
}
