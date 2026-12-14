import { requireRole } from '@/utils/auth'
import SelfRegistrationPortal from '@/components/SelfRegistrationPortal'

export default async function ClubAdminPage() {
  const session = await requireRole('club_admin')

  return (
    <SelfRegistrationPortal
      role="club_admin"
      userId={session.userId}
      email={session.email}
    />
  )
}
