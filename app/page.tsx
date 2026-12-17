import { DASHBOARD_BY_ROLE, getSession } from '@/utils/auth'
import { createClient } from '@/utils/supabase/server'
import PublicHomeClient from '@/components/PublicHomeClient'

export default async function RootPage() {
  const [session, supabase] = await Promise.all([getSession(), createClient()])

  const [{ data: tournaments }, { data: settings }] = await Promise.all([
    supabase.from('tournaments').select('*').order('start_date', { ascending: false }),
    supabase
      .from('app_settings')
      .select('app_title, logo_url, portal_app_url')
      .eq('id', 1)
      .maybeSingle(),
  ])

  const dashboardHref = session ? DASHBOARD_BY_ROLE[session.role] : null

  return (
    <PublicHomeClient
      tournaments={tournaments ?? []}
      dashboardHref={dashboardHref}
      appTitle={settings?.app_title ?? 'BADMINTON PLANNER - PBSI POHUWATO'}
      logoUrl={settings?.logo_url ?? null}
      portalAppUrl={settings?.portal_app_url ?? 'https://pbsi-pohuwato-portal.vercel.app'}
    />
  )
}
