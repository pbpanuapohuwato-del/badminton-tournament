import { requireRole } from '@/utils/auth'
import RefereeDashboardClient from '@/components/RefereeDashboardClient'

export default async function RefereePage() {
  const session = await requireRole('referee')

  return <RefereeDashboardClient userId={session.userId} />
}
