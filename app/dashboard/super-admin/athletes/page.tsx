import { requireRole } from '@/utils/auth'
import ManageAthletesClient from '@/components/ManageAthletesClient'

export default async function SuperAdminAthletesPage({
  searchParams,
}: {
  searchParams: Promise<{ club?: string }>
}) {
  const [session, sp] = await Promise.all([requireRole('super_admin'), searchParams])
  const initialClubId = typeof sp.club === 'string' ? sp.club : 'all'
  return <ManageAthletesClient userId={session.userId} initialClubId={initialClubId} />
}
