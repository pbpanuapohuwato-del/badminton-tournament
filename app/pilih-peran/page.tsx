import { redirect } from 'next/navigation'
import { DASHBOARD_BY_ROLE, getSession } from '@/utils/auth'
import { createClient } from '@/utils/supabase/server'
import RolePickerClient from '@/components/RolePickerClient'

export default async function PilihPeranPage() {
  const session = await getSession()
  if (!session) {
    redirect('/login')
  }

  // Jika hanya memiliki 1 peran, langsung masuk ke dashboard tanpa perlu memilih
  if (session.roles.length <= 1) {
    redirect(DASHBOARD_BY_ROLE[session.roles[0]])
  }

  const supabase = await createClient()
  const { data: settings } = await supabase
    .from('app_settings')
    .select('app_title, logo_url, portal_app_url')
    .eq('id', 1)
    .maybeSingle()

  return (
    <RolePickerClient
      fullName={session.fullName}
      email={session.email}
      avatarUrl={session.avatarUrl}
      roles={session.roles}
      activeRole={session.role}
      appTitle={settings?.app_title ?? 'BADMINTON PLANNER - PBSI POHUWATO'}
      logoUrl={settings?.logo_url ?? null}
      portalAppUrl={settings?.portal_app_url ?? 'https://pbsipohuwato.vercel.app'}
    />
  )
}
