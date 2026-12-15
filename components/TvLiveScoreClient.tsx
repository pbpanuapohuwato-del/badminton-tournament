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
        className="w-16 h-16 md:w-24 md:h-24 rounded-full object-cover border-4 border-white/80 shrink-0 shadow-lg"
      />
    )
  }
  return (
    <div className="w-16 h-16 md:w-24 md:h-24 rounded-full bg-white/20 border-4 border-white/60 flex items-center justify-center text-2xl md:text-4xl font-black text-white shrink-0">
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
    <div
      className="min-h-screen flex flex-col justify-between p-4 md:p-6"
      style={{ backgroundColor: '#020617', color: '#ffffff' }}
    >
      {/* Top TV Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo"
              className="w-11 h-11 md:w-14 md:h-14 rounded-xl object-cover bg-white"
            />
          )}
          <div>
            <h1
              className="text-lg md:text-2xl font-black tracking-wide"
              style={{ color: '#ffffff' }}
            >
              {appTitle}
            </h1>
            <p className="text-xs md:text-sm text-emerald-400 font-bold tracking-widest uppercase">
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
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 transition"
          >
            ⛶ Layar Penuh
          </button>
        </div>
      </header>

      {/* Main Scoreboard Grid (hampir penuh layar) */}
      <main className="flex-1 flex items-stretch py-4 md:py-6">
        {displayMatches.length === 0 ? (
          <div className="w-full flex flex-col items-center justify-center text-center space-y-2">
            <p className="text-2xl md:text-4xl font-bold text-slate-400">
              Belum ada pertandingan berlangsung
            </p>
            <p className="text-sm md:text-base text-slate-500">
              Skor akan tampil otomatis secara real-time saat wasit memulai pertandingan.
            </p>
          </div>
        ) : (
          <div
            className={`w-full grid gap-5 ${
              displayMatches.length === 1 ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
            }`}
          >
            {displayMatches.map((m) => {
              const sets = parseScoreDetail(m.score_detail)
              const currentSet = sets[sets.length - 1] ?? { p1: 0, p2: 0 }
              const p1Meta = findParticipant(m.category_id, m.player_1_name)
              const p2Meta = findParticipant(m.category_id, m.player_2_name)

              const sides = [
                {
                  name: m.player_1_name,
                  meta: p1Meta,
                  score: currentSet.p1,
                  rowBg: '#1e3a8a', // Biru Tua
                  clubColor: '#bfdbfe',
                  scoreBg: '#facc15', // Kuning Emas
                  scoreColor: '#0f172a',
                },
                {
                  name: m.player_2_name,
                  meta: p2Meta,
                  score: currentSet.p2,
                  rowBg: '#881337', // Merah Maron
                  clubColor: '#fecdd3',
                  scoreBg: '#ffffff', // Putih Kontras
                  scoreColor: '#881337',
                },
              ]

              return (
                <div
                  key={m.id}
                  className="rounded-3xl p-5 md:p-8 flex flex-col justify-between gap-5 shadow-2xl border-2 border-slate-200"
                  style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span
                        className="text-base md:text-2xl font-black"
                        style={{ color: '#1e3a8a' }}
                      >
                        {m.category_name} • {m.round}
                      </span>
                      <p className="text-xs md:text-base font-semibold" style={{ color: '#475569' }}>
                        {m.court_name || 'Lapangan'} • Match #{m.match_number}
                      </p>
                    </div>
                    <span
                      className="px-4 py-1.5 rounded-full text-xs md:text-sm font-black tracking-wider shrink-0"
                      style={{
                        backgroundColor: m.status === 'ongoing' ? '#dc2626' : '#334155',
                        color: '#ffffff',
                      }}
                    >
                      {m.status === 'ongoing' ? '● LIVE' : 'TERJADWAL'}
                    </span>
                  </div>

                  {/* Side 1 (Biru Tua) vs Side 2 (Merah Maron) */}
                  <div className="flex-1 flex flex-col justify-center gap-4">
                    {sides.map((side, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-4 rounded-2xl p-4 md:p-6 shadow-md"
                        style={{ backgroundColor: side.rowBg }}
                      >
                        <div className="flex items-center gap-4 md:gap-5 min-w-0">
                          <div className="flex -space-x-3 shrink-0">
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
                              <p
                                className="text-xs md:text-base font-bold uppercase tracking-wide truncate"
                                style={{ color: side.clubColor }}
                              >
                                {side.meta.club_name}
                              </p>
                            )}
                            <p
                              className="text-2xl md:text-4xl lg:text-5xl font-black truncate"
                              style={{ color: '#ffffff' }}
                            >
                              {side.name}
                            </p>
                          </div>
                        </div>

                        <div
                          className="min-w-[88px] md:min-w-[130px] px-4 py-2 rounded-2xl text-center text-6xl md:text-8xl font-black tabular-nums shrink-0 shadow-inner"
                          style={{ backgroundColor: side.scoreBg, color: side.scoreColor }}
                        >
                          {side.score}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Set History */}
                  <div
                    className="flex items-center justify-between text-sm md:text-lg font-bold border-t border-slate-200 pt-3"
                    style={{ color: '#334155' }}
                  >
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
