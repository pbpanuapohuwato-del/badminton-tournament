'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import type { Tables } from '@/utils/database.types'
import { parseScoreDetail } from '@/utils/bracketEngine'

type LiveMatchRow = Tables<'public_live_matches'>
type VerifiedParticipant = Tables<'public_verified_participants'>

function TvAvatar({ name, photoUrl }: { name: string | null; photoUrl: string | null }) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?'
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name ?? 'Atlet'}
        className="w-12 h-12 md:w-16 md:h-16 rounded-full object-cover border-2 border-indigo-400/50 shrink-0"
      />
    )
  }
  return (
    <div className="w-12 h-12 md:w-16 md:h-16 rounded-full bg-indigo-600/30 border-2 border-indigo-400/50 flex items-center justify-center text-lg md:text-2xl font-bold text-indigo-200 shrink-0">
      {initial}
    </div>
  )
}

async function fetchTvData(supabase: ReturnType<typeof createClient>) {
  return Promise.all([
    supabase
      .from('public_live_matches')
      .select('*')
      .in('status', ['ongoing', 'scheduled'])
      .eq('is_bye', false)
      .order('court_name', { ascending: true })
      .order('match_number', { ascending: true }),
    supabase.from('app_settings').select('app_title, logo_url').eq('id', 1).maybeSingle(),
    supabase.from('public_verified_participants').select('*'),
  ])
}

export default function TvLiveScoreClient() {
  const [matches, setMatches] = useState<LiveMatchRow[]>([])
  const [participants, setParticipants] = useState<VerifiedParticipant[]>([])
  const [appTitle, setAppTitle] = useState('BADMINTON PLANNER - PBSI POHUWATO')
  const [logoUrl, setLogoUrl] = useState('')
  const [courtFilter, setCourtFilter] = useState('all')
  const supabase = createClient()

  const apply = useCallback((res: Awaited<ReturnType<typeof fetchTvData>>) => {
    const [mRes, sRes, pRes] = res
    setMatches(mRes.data ?? [])
    if (sRes.data) {
      setAppTitle(sRes.data.app_title)
      setLogoUrl(sRes.data.logo_url ?? '')
    }
    setParticipants(pRes.data ?? [])
  }, [])

  useEffect(() => {
    let active = true
    void fetchTvData(supabase).then((res) => {
      if (active) apply(res)
    })

    const channel = supabase
      .channel('tv-live-scores')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        () => {
          void fetchTvData(supabase).then((res) => {
            if (active) apply(res)
          })
        }
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [supabase, apply])

  const courts = Array.from(
    new Set(matches.map((m) => m.court_name).filter((c): c is string => Boolean(c)))
  )

  const ongoing = matches.filter(
    (m) => m.status === 'ongoing' && (courtFilter === 'all' || m.court_name === courtFilter)
  )
  const displayMatches =
    ongoing.length > 0
      ? ongoing
      : matches
          .filter((m) => courtFilter === 'all' || m.court_name === courtFilter)
          .slice(0, 4)

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen()
    } else {
      void document.exitFullscreen()
    }
  }

  const findParticipant = (categoryId: string | null, sideName: string | null) => {
    if (!categoryId || !sideName) return undefined
    return participants.find((p) => {
      if (p.category_id !== categoryId) return false
      const pairName =
        p.player_1_name && p.player_2_name
          ? `${p.player_1_name} & ${p.player_2_name}`
          : p.player_1_name
      return p.team_name === sideName || pairName === sideName
    })
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 md:p-6 flex flex-col justify-between">
      {/* Top TV Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo"
              className="w-10 h-10 md:w-12 md:h-12 rounded-xl object-cover bg-white"
            />
          )}
          <div>
            <h1 className="text-lg md:text-2xl font-black tracking-wide text-white">
              {appTitle}
            </h1>
            <p className="text-xs text-emerald-400 font-bold tracking-widest uppercase">
              ● LIVE COURT SCOREBOARD
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {courts.length > 0 && (
            <select
              value={courtFilter}
              onChange={(e) => setCourtFilter(e.target.value)}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="all">Semua Lapangan</option>
              {courts.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-500 transition"
          >
            ⛶ Layar Penuh
          </button>
        </div>
      </header>

      {/* Main Scoreboard Grid */}
      <main className="flex-1 flex items-center justify-center py-6">
        {displayMatches.length === 0 ? (
          <div className="text-center space-y-2">
            <p className="text-2xl font-bold text-slate-400">
              Belum ada pertandingan berlangsung
            </p>
            <p className="text-sm text-slate-500">
              Skor akan tampil otomatis secara real-time saat wasit memulai pertandingan.
            </p>
          </div>
        ) : (
          <div
            className={`w-full grid gap-6 ${
              displayMatches.length === 1
                ? 'grid-cols-1 max-w-5xl'
                : 'grid-cols-1 lg:grid-cols-2'
            }`}
          >
            {displayMatches.map((m) => {
              const sets = parseScoreDetail(m.score_detail)
              const currentSet = sets[sets.length - 1] ?? { p1: 0, p2: 0 }
              const p1Meta = findParticipant(m.category_id, m.player_1_name)
              const p2Meta = findParticipant(m.category_id, m.player_2_name)

              return (
                <div
                  key={m.id}
                  className="bg-slate-900 border-2 border-slate-800 rounded-3xl p-6 md:p-8 space-y-6 shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm md:text-base font-bold text-indigo-300">
                        {m.category_name} • {m.round}
                      </span>
                      <p className="text-xs text-slate-400">
                        {m.court_name || 'Lapangan'} • Match #{m.match_number}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black tracking-wider ${
                        m.status === 'ongoing'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {m.status === 'ongoing' ? '● LIVE' : 'TERJADWAL'}
                    </span>
                  </div>

                  {/* Side 1 vs Side 2 */}
                  <div className="space-y-4">
                    {[
                      { name: m.player_1_name, meta: p1Meta, score: currentSet.p1 },
                      { name: m.player_2_name, meta: p2Meta, score: currentSet.p2 },
                    ].map((side, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-4 bg-slate-950/80 border border-slate-800 rounded-2xl p-4 md:p-5"
                      >
                        <div className="flex items-center gap-3 md:gap-4 min-w-0">
                          <div className="flex -space-x-2 shrink-0">
                            <TvAvatar
                              name={side.meta?.player_1_name ?? side.name}
                              photoUrl={side.meta?.player_1_photo ?? null}
                            />
                            {side.meta?.player_2_name && (
                              <TvAvatar
                                name={side.meta.player_2_name}
                                photoUrl={side.meta.player_2_photo ?? null}
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            {side.meta?.club_name && (
                              <p className="text-xs md:text-sm font-semibold text-indigo-400 truncate">
                                {side.meta.club_name}
                              </p>
                            )}
                            <p className="text-xl md:text-3xl font-black text-white truncate">
                              {side.name}
                            </p>
                          </div>
                        </div>

                        <div className="text-5xl md:text-7xl font-black text-emerald-400 tabular-nums shrink-0">
                          {side.score}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Set History */}
                  <div className="flex items-center justify-between text-xs md:text-sm text-slate-400 border-t border-slate-800 pt-3">
                    <span>Skor Set: {m.score || '0-0'}</span>
                    <span>{m.tournament_title}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
