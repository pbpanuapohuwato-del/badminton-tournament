import { requireRole } from '@/utils/auth'
import ManageMatchesClient from '@/components/ManageMatchesClient'

export default async function SuperAdminMatchesPage() {
  const session = await requireRole('super_admin')

  return (
    <ManageMatchesClient
      backHref="/dashboard/super-admin"
      userId={session.userId}
      isSuperAdmin
    />
  )
}
