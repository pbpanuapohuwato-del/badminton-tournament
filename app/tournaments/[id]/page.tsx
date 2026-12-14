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

  const [{ data: tournament }, { data: categories }, { data: participants }] =
    await Promise.all([
      supabase.from('tournaments').select('*').eq('id', id).maybeSingle(),
      supabase.from('categories').select('*').eq('tournament_id', id).order('name'),
      supabase
        .from('public_verified_participants')
        .select('*')
        .eq('tournament_id', id)
        .order('created_at', { ascending: true }),
    ])

  if (!tournament) notFound()

  return (
    <PublicTournamentDetailClient
      tournament={tournament}
      categories={categories ?? []}
      participants={participants ?? []}
    />
  )
}
