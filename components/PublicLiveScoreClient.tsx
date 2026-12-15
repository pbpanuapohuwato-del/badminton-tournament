'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import type { Tables } from '@/utils/database.types'
import ThemeToggle from '@/components/ThemeToggle'

type LiveMatchRow = Tables<'public_live_matches'>
type VerifiedParticipant = Tables<'public_verified_participants'>

function PlayerAvatar({ name, photoUrl }: { name: string | null; photoUrl: string | null }) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?'
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name ?? 'Atlet'}
        className="w-8 h-8 rounded-full object-cover border border-slate-600 shrink-0"
      />
    )
  }
  return (
    <div className="w-8 h-8 rounded-full bg-indigo-600/25 border border-indigo-500/40 flex items-center justify-center text-xs font-bold text-indigo-300 shrink-0">
      {initial}
    </div>
  )
}

async function fetchPublicLiveMatches(supabase: ReturnType<typeof createClient>) {
  return supabase
    .from('public_live_matches')
    .select('*')
    .order('round_number', { ascending: true })
    .order('match_number', { ascending: true })
}

export default function PublicLiveScoreClient() {
  const [rows, setRows] = useState<LiveMatchRow[]>([])
  const [participants, setParticipants] = useState<VerifiedParticipant[]>([])
  const [appTitle, setAppTitle] = useState('BADMINTON PLANNER - PBSI POHUWATO')
  const [logoUrl, setLogoUrl] = useState('')
  const [filterStatus, setFilterStatus] = useState<'all' | 'ongoing' | 'scheduled' | 'finished'>(
    'all'
  )
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  const apply = useCallback((res: Awaited<ReturnType<typeof fetchPublicLiveMatches>>) => {
    setRows(res.data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void Promise.all([
      fetchPublicLiveMatches(supabase),
      supabase.from('app_settings').select('app_title, logo_url').eq('id', 1).maybeSingle(),
      supabase.from('public_verified_participants').select('*'),
    ]).then(([res, settingsRes, partRes]) => {
      if (!active) return
      if (settingsRes.data) {
        setAppTitle(settingsRes.data.app_title)
        setLogoUrl(settingsRes.data.logo_url ?? '')
      }
      setParticipants(partRes.data ?? [])
      apply(res)
    })

    const channel = supabase
      .channel('public-live-scores')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        () => {
          void fetchPublicLiveMatches(supabase).then((res) => {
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

  const filtered = rows.filter((r) => {
    if (r.is_bye) return false
    if (filterStatus !== 'all' && r.status !== filterStatus) return false
    return true
  })

  // Urutkan: ongoing paling atas, lalu scheduled, lalu finished
  const sorted = [...filtered].sort((a, b) => {
    const rank = (s: string | null) => (s === 'ongoing' ? 0 : s === 'scheduled' ? 1 : 2)
    return rank(a.status) - rank(b.status)
  })

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="bg-slate-800 p-5 md:p-6 rounded-xl border border-slate-700 flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt="Logo"
                className="w-10 h-10 rounded-xl object-cover bg-white border border-slate-600 shrink-0"
              />
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg md:text-2xl font-bold">{appTitle} — Live Score</h1>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  ● REALTIME
                </span>
              </div>
              <p className="text-xs md:text-sm text-slate-400 mt-1">
                Pantau skor pertandingan badminton secara langsung tanpa perlu refresh.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <Link
              href="/tv"
              className="rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-600 transition"
            >
              📺 Layar TV
            </Link>
            <Link
              href="/login"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
            >
              Masuk Akun
            </Link>
          </div>
        </header>

        <div className="flex overflow-x-auto gap-2 pb-1">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'ongoing', label: 'Sedang Berlangsung' },
            { key: 'scheduled', label: 'Terjadwal' },
            { key: 'finished', label: 'Selesai' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilterStatus(item.key as typeof filterStatus)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                filterStatus === item.key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat live score...</p>
        ) : sorted.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Belum ada pertandingan yang ditampilkan.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sorted.map((m) => (
              <div
                key={m.id}
                className={`p-5 rounded-xl border space-y-3 ${
                  m.status === 'ongoing'
                    ? 'bg-slate-800 border-amber-500/40 shadow-lg shadow-amber-500/5'
                    : 'bg-slate-800/80 border-slate-700'
                }`}
              >
                <div className="flex justify-between items-center text-xs">
                  <span className="text-indigo-300 font-semibold truncate">
                    {m.tournament_title} • {m.category_name}
                  </span>
                  {m.status === 'ongoing' ? (
                    <span className="shrink-0 text-[11px] font-bold text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-full animate-pulse">
                      ● LIVE
                    </span>
                  ) : (
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {m.status === 'finished' ? 'Selesai' : 'Terjadwal'}
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-400">
                  {m.round} • Match #{m.match_number}
                  {m.court_name ? ` • ${m.court_name}` : ''}
                </p>

                <div className="space-y-1.5 text-sm font-semibold">
                  {[
                    { sideName: m.player_1_name },
                    { sideName: m.player_2_name },
                  ].map(({ sideName }, idx) => {
                    const matched = participants.find((p) => {
                      if (p.category_id !== m.category_id) return false
                      const pairName =
                        p.player_1_name && p.player_2_name
                          ? `${p.player_1_name} & ${p.player_2_name}`
                          : p.player_1_name
                      return p.team_name === sideName || pairName === sideName
                    })
                    const isWinner = Boolean(m.winner_name && m.winner_name === sideName)
                    return (
                      <div
                        key={idx}
                        className={`px-3 py-2 rounded-lg border flex justify-between items-center gap-2 ${
                          isWinner
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                            : 'bg-slate-900/60 border-slate-700 text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex -space-x-1.5 shrink-0">
                            <PlayerAvatar
                              name={matched?.player_1_name ?? sideName}
                              photoUrl={matched?.player_1_photo ?? null}
                            />
                            {matched?.player_2_name && (
                              <PlayerAvatar
                                name={matched.player_2_name}
                                photoUrl={matched.player_2_photo ?? null}
                              />
                            )}
                          </div>
                          <span className="truncate">{sideName}</span>
                        </div>
                        {isWinner && (
                          <span className="text-[10px] text-emerald-400 shrink-0">MENANG</span>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="flex justify-between items-center pt-1 text-xs">
                  <span className="text-slate-300 font-bold">
                    {m.score ? `Skor: ${m.score}` : 'Belum mulai'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
