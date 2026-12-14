import { requireRole } from '@/utils/auth'
import ManageCategoriesClient from '@/components/ManageCategoriesClient'

export default async function SuperAdminCategoriesPage() {
  const session = await requireRole('super_admin')

  return (
    <ManageCategoriesClient
      backHref="/dashboard/super-admin"
      userId={session.userId}
      isSuperAdmin
    />
  )
}
