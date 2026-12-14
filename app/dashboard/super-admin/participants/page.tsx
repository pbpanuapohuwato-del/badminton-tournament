import { requireRole } from '@/utils/auth'
import ManageRegistrationsClient from '@/components/ManageRegistrationsClient'

export default async function SuperAdminParticipantsPage() {
  const session = await requireRole('super_admin')

  return (
    <ManageRegistrationsClient
      backHref="/dashboard/super-admin"
      userId={session.userId}
      isSuperAdmin
    />
  )
}
