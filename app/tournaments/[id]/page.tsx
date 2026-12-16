import { notFound } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import PublicTournamentDetailClient from '@/components/PublicTournamentDetailClient'

export default async function PublicTournamentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: tournament }, { data: categories }, { data: participants }, { data: settings }] =
    await Promise.all([
      supabase.from('tournaments').select('*').eq('id', id).maybeSingle(),
      supabase.from('categories').select('*').eq('tournament_id', id).order('name'),
      supabase
        .from('public_verified_participants')
        .select('*')
        .eq('tournament_id', id)
        .order('created_at', { ascending: true }),
      supabase.from('app_settings').select('app_title, logo_url').eq('id', 1).maybeSingle(),
    ])

  if (!tournament) notFound()

  const shouldLoadMatches = tournament.is_draw_published || tournament.is_schedule_published
  const shouldLoadGroups = tournament.is_draw_published

  const [matchesRes, groupsRes, groupMembersRes] = await Promise.all([
    shouldLoadMatches
      ? supabase
          .from('public_tournament_matches')
          .select('*')
          .eq('tournament_id', id)
          .order('round_number', { ascending: true })
          .order('match_number', { ascending: true })
      : Promise.resolve({ data: [] }),
    shouldLoadGroups
      ? supabase
          .from('public_tournament_groups')
          .select('*')
          .eq('tournament_id', id)
          .order('group_order', { ascending: true })
      : Promise.resolve({ data: [] }),
    shouldLoadGroups
      ? supabase
          .from('public_tournament_group_members')
          .select('*')
          .eq('tournament_id', id)
      : Promise.resolve({ data: [] }),
  ])

  return (
    <PublicTournamentDetailClient
      tournament={tournament}
      categories={categories ?? []}
      participants={participants ?? []}
      publicMatches={matchesRes.data ?? []}
      publicGroups={groupsRes.data ?? []}
      publicGroupMembers={groupMembersRes.data ?? []}
      appTitle={settings?.app_title ?? 'BADMINTON PLANNER - PBSI POHUWATO'}
      logoUrl={settings?.logo_url ?? null}
    />
  )
}
