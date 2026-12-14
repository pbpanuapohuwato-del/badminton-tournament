import { DASHBOARD_BY_ROLE, getSession } from '@/utils/auth'
import { createClient } from '@/utils/supabase/server'
import PublicHomeClient from '@/components/PublicHomeClient'

export default async function RootPage() {
  const [session, supabase] = await Promise.all([getSession(), createClient()])

  const { data: tournaments } = await supabase
    .from('tournaments')
    .select('*')
    .order('start_date', { ascending: false })

  const dashboardHref = session ? DASHBOARD_BY_ROLE[session.role] : null

  return <PublicHomeClient tournaments={tournaments ?? []} dashboardHref={dashboardHref} />
}
