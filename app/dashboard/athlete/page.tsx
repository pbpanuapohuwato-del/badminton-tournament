import { requireRole } from '@/utils/auth'
import SelfRegistrationPortal from '@/components/SelfRegistrationPortal'

export default async function AthletePage() {
  const session = await requireRole('athlete')

  return (
    <SelfRegistrationPortal
      role="athlete"
      userId={session.userId}
      email={session.email}
    />
  )
}
