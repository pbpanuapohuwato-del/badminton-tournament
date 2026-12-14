import { requireRole } from '@/utils/auth'
import AppSettingsClient from '@/components/AppSettingsClient'

export default async function SuperAdminSettingsPage() {
  await requireRole('super_admin')

  return <AppSettingsClient />
}
