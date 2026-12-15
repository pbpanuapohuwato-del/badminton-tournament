'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import type { Tables } from '@/utils/database.types'
import { parseScoreDetail } from '@/utils/bracketEngine'
import { matchBelongsToTvCourt } from '@/utils/tvAccessCode'

type LiveMatchRow = Tables<'public_live_matches'>
type VerifiedParticipant = Tables<'public_verified_participants'>

type TvCourtSession = {
  display_id: string
  tournament_id: string
  tournament_title: string
  venue_name: string
  court_name: string
  access_code: string
}

const TV_STORAGE_KEY = 'smash_tv_court_access_code'

function TvAvatar({ name, photoUrl }: { name: string | null; photoUrl: string | null }) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?'
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name ?? 'Atlet'}
        className="w-20 h-20 md:w-28 md:h-28 rounded-full object-cover border-4 border-white/80 shrink-0 shadow-lg"
      />
    )
  }
  return (
    <div className="w-20 h-20 md:w-28 md:h-28 rounded-full bg-white/20 border-4 border-white/60 flex items-center justify-center text-3xl md:text-5xl font-black text-white shrink-0">
      {initial}
    </div>
  )
}

async function verifyCodeRpc(
  supabase: ReturnType<typeof createClient>,
  code: string
): Promise<TvCourtSession | null> {
  const cleaned = code.trim().toUpperCase()
  if (!cleaned) return null
  const { data, error } = await supabase.rpc('verify_tv_court_code', { p_code: cleaned })
  if (error || !data || data.length === 0) return null
  return data[0] as TvCourtSession
}

async function fetchCourtMatches(
  supabase: ReturnType<typeof createClient>,
  tournamentId: string
) {
  return Promise.all([
    supabase
      .from('public_live_matches')
      .select('*')
      .eq('tournament_id', tournamentId)
      .eq('is_bye', false)
      .order('scheduled_time', { ascending: true, nullsFirst: false })
      .order('round_number', { ascending: true })
      .order('match_number', { ascending: true }),
    supabase
      .from('public_verified_participants')
      .select('*')
      .eq('tournament_id', tournamentId),
  ])
}

function formatTimeShort(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

export default function TvLiveScoreClient({ initialCode = '' }: { initialCode?: string }) {
  const [appTitle, setAppTitle] = useState('BADMINTON PLANNER - PBSI POHUWATO')
  const [logoUrl, setLogoUrl] = useState('')

  const [session, setSession] = useState<TvCourtSession | null>(null)
  const [codeInput, setCodeInput] = useState(initialCode.toUpperCase())
  const [verifying, setVerifying] = useState(true)
  const [codeError, setCodeError] = useState('')

  const [matches, setMatches] = useState<LiveMatchRow[]>([])
  const [participants, setParticipants] = useState<VerifiedParticipant[]>([])

  const supabase = createClient()

  // 1. Muat branding aplikasi & coba verifikasi otomatis kode dari URL atau localStorage
  useEffect(() => {
    let active = true
    const storedCode =
      typeof window !== 'undefined' ? window.localStorage.getItem(TV_STORAGE_KEY) ?? '' : ''
    const bootCode = initialCode.trim() || storedCode.trim()

    void Promise.all([
      supabase.from('app_settings').select('app_title, logo_url').eq('id', 1).maybeSingle(),
      bootCode ? verifyCodeRpc(supabase, bootCode) : Promise.resolve(null),
    ]).then(([settingsRes, verified]) => {
      if (!active) return
      if (settingsRes.data) {
        setAppTitle(settingsRes.data.app_title)
        setLogoUrl(settingsRes.data.logo_url ?? '')
      }
      if (verified) {
        setSession(verified)
        setCodeInput(verified.access_code)
        try {
          window.localStorage.setItem(TV_STORAGE_KEY, verified.access_code)
        } catch {
          // Abaikan jika storage diblokir
        }
      } else if (bootCode) {
        try {
          window.localStorage.removeItem(TV_STORAGE_KEY)
        } catch {
          // Abaikan
        }
        if (initialCode.trim()) {
          setCodeError('Kode Layar TV pada tautan tidak valid atau sudah dinonaktifkan.')
        }
      }
      setVerifying(false)
    })

    return () => {
      active = false
    }
  }, [supabase, initialCode])

  const applyCourtData = useCallback(
    (res: Awaited<ReturnType<typeof fetchCourtMatches>>) => {
      const [mRes, pRes] = res
      setMatches(mRes.data ?? [])
      setParticipants(pRes.data ?? [])
    },
    []
  )

  // 2. Saat kode TV sudah terverifikasi: muat pertandingan turnamen itu & dengarkan Realtime
  useEffect(() => {
    if (!session) return
    let active = true

    const reload = async () => {
      const res = await fetchCourtMatches(supabase, session.tournament_id)
      if (active) applyCourtData(res)
    }

    void reload()

    const channel = supabase
      .channel(`tv-court-${session.display_id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        () => {
          void reload()
        }
      )
      .subscribe()

    // Re-verifikasi status aktif kode setiap 60 detik agar jika panitia menonaktifkan/reset kode,
    // layar TV otomatis terkunci kembali.
    const checkTimer = window.setInterval(() => {
      void verifyCodeRpc(supabase, session.access_code).then((stillValid) => {
        if (!active) return
        if (!stillValid) {
          try {
            window.localStorage.removeItem(TV_STORAGE_KEY)
          } catch {
            // Abaikan
          }
          setSession(null)
          setMatches([])
          setCodeError('Sesi Layar TV berakhir karena kode telah dinonaktifkan atau direset oleh panitia.')
        } else if (
          stillValid.court_name !== session.court_name ||
          stillValid.venue_name !== session.venue_name
        ) {
          setSession(stillValid)
        }
      })
    }, 60000)

    return () => {
      active = false
      window.clearInterval(checkTimer)
      void supabase.removeChannel(channel)
    }
  }, [supabase, session, applyCourtData])

  const handleSubmitCode = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = codeInput.trim().toUpperCase()
    if (!clean) {
      setCodeError('Silakan masukkan Kode Layar TV dari Admin Turnamen atau Super Admin.')
      return
    }
    setVerifying(true)
    setCodeError('')

    const verified = await verifyCodeRpc(supabase, clean)
    setVerifying(false)

    if (!verified) {
      setCodeError(
        'Kode Layar TV tidak ditemukan atau sedang dinonaktifkan. Periksa kembali kode dari panitia.'
      )
      return
    }

    try {
      window.localStorage.setItem(TV_STORAGE_KEY, verified.access_code)
    } catch {
      // Abaikan
    }
    setSession(verified)
    setCodeInput(verified.access_code)
  }

  const handleLockAndSwitchCode = () => {
    try {
      window.localStorage.removeItem(TV_STORAGE_KEY)
    } catch {
      // Abaikan
    }
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', '/tv')
    }
    setSession(null)
    setMatches([])
    setCodeInput('')
    setCodeError('')
  }

  // Filter hanya pertandingan di lapangan yang dikunci oleh kode TV ini
  const courtMatches = useMemo(() => {
    if (!session) return []
    return matches.filter((m) =>
      matchBelongsToTvCourt(m.court_name, session.court_name, session.venue_name)
    )
  }, [matches, session])

  const activeMatch = useMemo(() => {
    const ongoing = courtMatches.find((m) => m.status === 'ongoing')
    if (ongoing) return { match: ongoing, mode: 'live' as const }
    const nextScheduled = courtMatches.find((m) => m.status === 'scheduled')
    if (nextScheduled) return { match: nextScheduled, mode: 'upcoming' as const }
    return null
  }, [courtMatches])

  const lastFinishedMatch = useMemo(() => {
    const finished = courtMatches.filter((m) => m.status === 'finished')
    return finished.length > 0 ? finished[finished.length - 1] : null
  }, [courtMatches])

  const queuedCount = useMemo(
    () =>
      courtMatches.filter(
        (m) => m.status === 'scheduled' && m.id !== activeMatch?.match.id
      ).length,
    [courtMatches, activeMatch]
  )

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

  // ===== LAYAR KUNCI / AKTIVASI KODE TV =====
  if (!session) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-4 md:p-8"
        style={{ backgroundColor: '#020617', color: '#ffffff' }}
      >
        <div
          className="w-full max-w-lg rounded-3xl p-6 sm:p-8 border shadow-2xl space-y-6"
          style={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}
        >
          <div className="flex flex-col items-center text-center space-y-3">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt="Logo"
                className="w-16 h-16 rounded-2xl object-cover bg-white p-1 shadow-md"
              />
            )}
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider border"
              style={{
                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                borderColor: 'rgba(245, 158, 11, 0.35)',
                color: '#fcd34d',
              }}
            >
              🔒 Khusus Internal Panitia
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black" style={{ color: '#ffffff' }}>
                Aktivasi Layar TV Lapangan
              </h1>
              <p className="text-xs sm:text-sm mt-1" style={{ color: '#94a3b8' }}>
                {appTitle}
              </p>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: '#cbd5e1' }}>
              Masukkan <strong>Kode Layar TV</strong> (Turnamen • Gedung • Lapangan) yang
              diperoleh dari <strong>Admin Turnamen</strong> atau <strong>Super Admin</strong>.
              Sekali diaktifkan, layar akan otomatis menampilkan seluruh pertandingan pada lapangan
              tersebut secara real-time.
            </p>
          </div>

          {codeError && (
            <div
              className="rounded-xl p-3 text-xs text-center border"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                borderColor: 'rgba(239, 68, 68, 0.3)',
                color: '#fca5a5',
              }}
            >
              {codeError}
            </div>
          )}

          <form onSubmit={handleSubmitCode} className="space-y-4">
            <div>
              <label
                className="block text-xs font-semibold mb-1.5"
                style={{ color: '#cbd5e1' }}
              >
                Kode Layar TV
              </label>
              <input
                type="text"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.toUpperCase())
                  setCodeError('')
                }}
                placeholder="CONTOH: KC26-PBH-L1-4829"
                autoFocus
                autoComplete="off"
                className="w-full rounded-xl px-4 py-3.5 text-center text-lg sm:text-xl font-mono font-bold tracking-widest uppercase border focus:outline-none"
                style={{
                  backgroundColor: '#020617',
                  borderColor: '#334155',
                  color: '#ffffff',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={verifying}
              className="w-full rounded-xl py-3.5 text-sm font-black tracking-wide transition disabled:opacity-50"
              style={{ backgroundColor: '#4f46e5', color: '#ffffff' }}
            >
              {verifying ? 'Memverifikasi Kode...' : '📺 Aktifkan Layar TV'}
            </button>
          </form>

          <div
            className="pt-4 border-t flex items-center justify-between text-xs"
            style={{ borderColor: '#1e293b', color: '#94a3b8' }}
          >
            <Link href="/live" className="hover:underline" style={{ color: '#60a5fa' }}>
              ← Live Score Publik
            </Link>
            <Link href="/" className="hover:underline" style={{ color: '#94a3b8' }}>
              Beranda Utama
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // ===== LAYAR SCOREBOARD TV TERKUNCI KE 1 LAPANGAN =====
  const m = activeMatch?.match ?? null
  const isLive = activeMatch?.mode === 'live'
  const sets = m ? parseScoreDetail(m.score_detail) : []
  const currentSet = sets[sets.length - 1] ?? { p1: 0, p2: 0 }
  const p1Meta = m ? findParticipant(m.category_id, m.player_1_name) : undefined
  const p2Meta = m ? findParticipant(m.category_id, m.player_2_name) : undefined

  const sides = m
    ? [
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
    : []

  return (
    <div
      className="min-h-screen flex flex-col justify-between p-4 md:p-6"
      style={{ backgroundColor: '#020617', color: '#ffffff' }}
    >
      {/* Top TV Header: Turnamen + Gedung + Lapangan Terkunci */}
      <header
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
        style={{ borderColor: '#1e293b' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo"
              className="w-12 h-12 md:w-14 md:h-14 rounded-xl object-cover bg-white shrink-0"
            />
          )}
          <div className="min-w-0">
            <h1
              className="text-lg md:text-2xl font-black tracking-wide truncate"
              style={{ color: '#ffffff' }}
            >
              {session.tournament_title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <span
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs md:text-sm font-black"
                style={{ backgroundColor: '#facc15', color: '#0f172a' }}
              >
                🏸 {session.court_name}
              </span>
              <span className="text-xs md:text-sm font-semibold" style={{ color: '#94a3b8' }}>
                📍 {session.venue_name}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="rounded-lg px-4 py-2 text-xs font-bold transition"
            style={{ backgroundColor: '#4f46e5', color: '#ffffff' }}
          >
            ⛶ Layar Penuh
          </button>
          <button
            type="button"
            onClick={handleLockAndSwitchCode}
            className="rounded-lg px-3.5 py-2 text-xs font-bold border transition"
            style={{
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              color: '#cbd5e1',
            }}
          >
            🔒 Ganti Kode
          </button>
        </div>
      </header>

      {/* Main Scoreboard Area (Full Screen 1 Lapangan) */}
      <main className="flex-1 flex items-stretch py-4 md:py-6">
        {!m ? (
          <div
            className="w-full rounded-3xl p-8 md:p-12 flex flex-col items-center justify-center text-center gap-5 border-2"
            style={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}
          >
            <div
              className="rounded-full px-5 py-1.5 text-sm md:text-base font-black tracking-widest uppercase"
              style={{ backgroundColor: '#1e3a8a', color: '#facc15' }}
            >
              🏸 {session.court_name} • {session.venue_name}
            </div>
            <p className="text-2xl md:text-5xl font-black" style={{ color: '#ffffff' }}>
              Menunggu Pertandingan Berikutnya
            </p>
            <p className="text-sm md:text-lg max-w-2xl" style={{ color: '#94a3b8' }}>
              Layar TV ini otomatis tersinkron ke <strong>{session.court_name}</strong>. Skor akan
              muncul seketika saat panitia menjadwalkan atau wasit memulai pertandingan di lapangan
              ini.
            </p>

            {lastFinishedMatch && (
              <div
                className="mt-4 w-full max-w-2xl rounded-2xl p-5 border text-left space-y-2"
                style={{ backgroundColor: '#020617', borderColor: '#334155' }}
              >
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: '#34d399' }}>
                  ✓ Hasil Pertandingan Terakhir di {session.court_name}
                </p>
                <p className="text-sm font-semibold" style={{ color: '#94a3b8' }}>
                  {lastFinishedMatch.category_name} • {lastFinishedMatch.round} • Match #
                  {lastFinishedMatch.match_number}
                </p>
                <p className="text-lg md:text-xl font-black" style={{ color: '#ffffff' }}>
                  {lastFinishedMatch.player_1_name} vs {lastFinishedMatch.player_2_name}
                </p>
                <p className="text-base md:text-lg font-bold" style={{ color: '#facc15' }}>
                  Skor: {lastFinishedMatch.score || '-'}
                  {lastFinishedMatch.winner_name
                    ? ` • Pemenang: ${lastFinishedMatch.winner_name}`
                    : ''}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div
            className="w-full rounded-3xl p-6 md:p-10 flex flex-col justify-between gap-6 shadow-2xl border-2 border-slate-200"
            style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
          >
            {/* Header Kartu Pertandingan */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span
                  className="text-xl md:text-4xl font-black block leading-tight"
                  style={{ color: '#1e3a8a' }}
                >
                  {m.category_name} • {m.round}
                </span>
                <p
                  className="text-sm md:text-xl font-bold mt-1"
                  style={{ color: '#475569' }}
                >
                  {session.court_name} • Match #{m.match_number}
                  {!isLive && m.scheduled_time ? ` • 🕒 ${formatTimeShort(m.scheduled_time)}` : ''}
                </p>
              </div>

              <span
                className="px-5 py-2 rounded-full text-sm md:text-xl font-black tracking-wider shrink-0"
                style={{
                  backgroundColor: isLive ? '#dc2626' : '#d97706',
                  color: '#ffffff',
                }}
              >
                {isLive ? '● LIVE' : '⏳ PARTAI BERIKUTNYA'}
              </span>
            </div>

            {/* Side 1 (Biru Tua + Emas) vs Side 2 (Merah Maron + Putih) */}
            <div className="flex-1 flex flex-col justify-center gap-5 md:gap-7">
              {sides.map((side, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-4 md:gap-6 rounded-2xl p-5 md:p-8 shadow-lg"
                  style={{ backgroundColor: side.rowBg }}
                >
                  <div className="flex items-center gap-4 md:gap-6 min-w-0">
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
                          className="text-sm md:text-xl font-bold uppercase tracking-wide truncate"
                          style={{ color: side.clubColor }}
                        >
                          {side.meta.club_name}
                        </p>
                      )}
                      <p
                        className="text-2xl sm:text-4xl md:text-6xl font-black truncate leading-tight"
                        style={{ color: '#ffffff' }}
                      >
                        {side.name}
                      </p>
                    </div>
                  </div>

                  <div
                    className="min-w-[100px] md:min-w-[160px] px-5 py-3 rounded-2xl text-center text-6xl sm:text-7xl md:text-9xl font-black tabular-nums shrink-0 shadow-inner"
                    style={{ backgroundColor: side.scoreBg, color: side.scoreColor }}
                  >
                    {side.score}
                  </div>
                </div>
              ))}
            </div>

            {/* Footer Kartu: Riwayat Set + Antrean Lapangan */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 text-base md:text-2xl font-bold border-t-2 border-slate-200 pt-4"
              style={{ color: '#1e293b' }}
            >
              <span>Skor Set: {m.score || '0-0'}</span>
              <span className="text-sm md:text-lg font-semibold" style={{ color: '#475569' }}>
                {queuedCount > 0
                  ? `${queuedCount} partai berikutnya antre di ${session.court_name}`
                  : `${session.venue_name} • ${appTitle}`}
              </span>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
