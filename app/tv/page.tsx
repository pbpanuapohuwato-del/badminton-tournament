import TvLiveScoreClient from '@/components/TvLiveScoreClient'

export default async function TvLivePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>
}) {
  const sp = await searchParams
  const initialCode = typeof sp.code === 'string' ? sp.code.trim() : ''
  return <TvLiveScoreClient initialCode={initialCode} />
}
