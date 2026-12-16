import { requireRole } from '@/utils/auth'
import ManageClubsClient from '@/components/ManageClubsClient'

export default async function SuperAdminClubsPage() {
  const session = await requireRole('super_admin')
  return <ManageClubsClient userId={session.userId} />
}
