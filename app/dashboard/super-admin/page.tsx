import { requireRole } from '@/utils/auth'
import SuperAdminDashboard from '@/components/SuperAdminDashboard'

export default async function SuperAdminPage() {
  const session = await requireRole('super_admin')

  return <SuperAdminDashboard email={session.email} />
}
