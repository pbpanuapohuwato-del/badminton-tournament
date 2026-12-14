import { redirect } from 'next/navigation'
import { DASHBOARD_BY_ROLE, getSession } from '@/utils/auth'
import ProfileSettingsClient from '@/components/ProfileSettingsClient'

export default async function ProfilePage() {
  const session = await getSession()
  if (!session) redirect('/login')

  return (
    <ProfileSettingsClient
      userId={session.userId}
      email={session.email}
      role={session.role}
      backHref={DASHBOARD_BY_ROLE[session.role]}
    />
  )
}
