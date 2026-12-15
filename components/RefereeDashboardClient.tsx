'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import type { MatchStatus, Tables } from '@/utils/database.types'
import {
  parseScoreDetail,
  validateAndComputeBadmintonScore,
  type SetScore,
} from '@/utils/bracketEngine'
import { CATEGORY_TYPE_LABEL, registrationDisplayName } from '@/utils/tournamentHelpers'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'

type PlayerBoxInfo = {
  name: string
  club: string
}

type CourtPositions = {
  // Side 1 (atas/kiri) & Side 2 (bawah/kanan): [rightBox, leftBox]
  side1Right: PlayerBoxInfo
  side1Left: PlayerBoxInfo
  side2Right: PlayerBoxInfo
  side2Left: PlayerBoxInfo
}

type UmpireSnapshot = {
  sets: SetScore[]
  currentSetIdx: number
  servingSide: 1 | 2
  leftSideTeam: 1 | 2
  game3Switched: boolean
  positions: CourtPositions
  callout: string
}

type UmpirePhase = 'setup' | 'playing' | 'interval' | 'summary'
type IntervalKind = 'midgame' | 'between_games'

async function fetchRefereeBundle(supabase: ReturnType<typeof createClient>, userId: string) {
  const [matchRes, catRes, tourRes, regRes, athRes] = await Promise.all([
    supabase
      .from('matches')
      .select('*')
      .eq('referee_id', userId)
      .order('scheduled_time', { ascending: true })
      .order('match_number', { ascending: true }),
    supabase.from('categories').select('*'),
    supabase.from('tournaments').select('*'),
    supabase.from('registrations').select('*'),
    supabase.from('athletes').select('*'),
  ])

  return { matchRes, catRes, tourRes, regRes, athRes }
}

function isSetWon(p1: number, p2: number): 1 | 2 | null {
  const high = Math.max(p1, p2)
  const low = Math.min(p1, p2)
  if ((high === 21 && high - low >= 2) || (high > 21 && high < 30 && high - low === 2) || high === 30) {
    return p1 > p2 ? 1 : 2
  }
  return null
}

export default function RefereeDashboardClient({ userId }: { userId: string }) {
  const [matches, setMatches] = useState<Tables<'matches'>[]>([])
  const [categories, setCategories] = useState<Tables<'categories'>[]>([])
  const [tournaments, setTournaments] = useState<Tables<'tournaments'>[]>([])
  const [registrations, setRegistrations] = useState<Tables<'registrations'>[]>([])
  const [athletes, setAthletes] = useState<Tables<'athletes'>[]>([])

  const [tab, setTab] = useState<'active' | 'finished'>('active')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Court-based Umpire State
  const [activeMatch, setActiveMatch] = useState<Tables<'matches'> | null>(null)
  const [phase, setPhase] = useState<UmpirePhase>('setup')
  const [sets, setSets] = useState<SetScore[]>([
    { p1: 0, p2: 0 },
    { p1: 0, p2: 0 },
    { p1: 0, p2: 0 },
  ])
  const [currentSetIdx, setCurrentSetIdx] = useState(0)
  const [servingSide, setServingSide] = useState<1 | 2>(1)
  const [leftSideTeam, setLeftSideTeam] = useState<1 | 2>(1)
  const [game3Switched, setGame3Switched] = useState(false)
  const [intervalKind, setIntervalKind] = useState<IntervalKind>('midgame')
  const [intervalSeconds, setIntervalSeconds] = useState(0)
  const [positions, setPositions] = useState<CourtPositions>({
    side1Right: { name: 'Pemain 1', club: '' },
    side1Left: { name: '', club: '' },
    side2Right: { name: 'Pemain 2', club: '' },
    side2Left: { name: '', club: '' },
  })
  const [callout, setCallout] = useState('Love all, play')
  const [shuttleCount, setShuttleCount] = useState(1)
  const [showShuttleConfirm, setShowShuttleConfirm] = useState(false)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)
  const [history, setHistory] = useState<UmpireSnapshot[]>([])

  const supabase = createClient()

  const applyBundle = useCallback(
    (res: Awaited<ReturnType<typeof fetchRefereeBundle>>) => {
      if (res.matchRes.error) {
        setErrorMsg(`Gagal memuat tugas pertandingan: ${res.matchRes.error.message}`)
      }
      setMatches(res.matchRes.data ?? [])
      setCategories(res.catRes.data ?? [])
      setTournaments(res.tourRes.data ?? [])
      setRegistrations(res.regRes.data ?? [])
      setAthletes(res.athRes.data ?? [])
      setLoading(false)
    },
    []
  )

  useEffect(() => {
    let active = true
    void fetchRefereeBundle(supabase, userId).then((res) => {
      if (active) applyBundle(res)
    })
    return () => {
      active = false
    }
  }, [supabase, userId, applyBundle])

  useEffect(() => {
    if (phase !== 'interval' || intervalSeconds <= 0) return
    const timer = setInterval(() => {
      setIntervalSeconds((s) => (s > 0 ? s - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [phase, intervalSeconds])

  const refresh = () => {
    void fetchRefereeBundle(supabase, userId).then(applyBundle)
  }

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  )
  const tournamentsById = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t])),
    [tournaments]
  )
  const registrationsById = useMemo(
    () => new Map(registrations.map((r) => [r.id, r])),
    [registrations]
  )
  const athletesById = useMemo(
    () => new Map(athletes.map((a) => [a.id, a])),
    [athletes]
  )

  const playerName = (m: Tables<'matches'>, side: 1 | 2) => {
    const regId = side === 1 ? m.player_1_reg_id : m.player_2_reg_id
    if (!regId) return 'TBD'
    const reg = registrationsById.get(regId)
    const cat = categoriesById.get(m.category_id)
    if (!reg) return 'TBD'
    return registrationDisplayName(reg, cat?.type, athletesById)
  }

  const getInitialPositions = (m: Tables<'matches'>): CourtPositions => {
    const cat = categoriesById.get(m.category_id)
    const r1 = m.player_1_reg_id ? registrationsById.get(m.player_1_reg_id) : undefined
    const r2 = m.player_2_reg_id ? registrationsById.get(m.player_2_reg_id) : undefined

    if (cat?.type === 'double' && r1 && r2) {
      const a11 = r1.athlete_1_id ? athletesById.get(r1.athlete_1_id) : undefined
      const a12 = r1.athlete_2_id ? athletesById.get(r1.athlete_2_id) : undefined
      const a21 = r2.athlete_1_id ? athletesById.get(r2.athlete_1_id) : undefined
      const a22 = r2.athlete_2_id ? athletesById.get(r2.athlete_2_id) : undefined
      return {
        side1Right: { name: a11?.full_name ?? 'P1A', club: a11?.club_name ?? r1.club_name ?? '' },
        side1Left: { name: a12?.full_name ?? 'P1B', club: a12?.club_name ?? r1.club_name ?? '' },
        side2Right: { name: a21?.full_name ?? 'P2A', club: a21?.club_name ?? r2.club_name ?? '' },
        side2Left: { name: a22?.full_name ?? 'P2B', club: a22?.club_name ?? r2.club_name ?? '' },
      }
    }

    const n1 = playerName(m, 1)
    const n2 = playerName(m, 2)
    const c1 = (r1?.athlete_1_id ? athletesById.get(r1.athlete_1_id)?.club_name : null) ?? r1?.club_name ?? ''
    const c2 = (r2?.athlete_1_id ? athletesById.get(r2.athlete_1_id)?.club_name : null) ?? r2?.club_name ?? ''
    return {
      side1Right: { name: n1, club: c1 },
      side1Left: { name: n1, club: c1 },
      side2Right: { name: n2, club: c2 },
      side2Left: { name: n2, club: c2 },
    }
  }

  const openUmpirePad = (m: Tables<'matches'>) => {
    setErrorMsg('')
    setSuccessMsg('')

    const existing = parseScoreDetail(m.score_detail)
    const initialSets: SetScore[] = [
      existing[0] ?? { p1: 0, p2: 0 },
      existing[1] ?? { p1: 0, p2: 0 },
      existing[2] ?? { p1: 0, p2: 0 },
    ]
    const activeIdx = existing.length >= 2 ? Math.min(2, existing.length - 1) : 0

    setSets(initialSets)
    setCurrentSetIdx(activeIdx)
    setServingSide(1)
    setLeftSideTeam(1)
    setGame3Switched(false)
    setIntervalSeconds(0)
    setPositions(getInitialPositions(m))
    setCallout('Love all, play')
    setShuttleCount(1)
    setShowShuttleConfirm(false)
    setHistory([])
    setActiveMatch(m)
    setPhase(m.status === 'ongoing' ? 'playing' : 'setup')
  }

  const syncLiveScore = async (nextSets: SetScore[]) => {
    if (!activeMatch) return
    const nonZero = nextSets.filter((s, i) => i === 0 || s.p1 > 0 || s.p2 > 0)
    const formatted = nonZero.map((s) => `${s.p1}-${s.p2}`).join(', ')

    const { error } = await supabase
      .from('matches')
      .update({
        status: 'ongoing',
        score: formatted,
        score_detail: nonZero,
      })
      .eq('id', activeMatch.id)

    if (error) {
      setErrorMsg(`Gagal sinkronisasi skor live: ${error.message}`)
    }
  }

  const handleStartFromSetup = async () => {
    if (!activeMatch) return
    setPhase('playing')
    await supabase
      .from('matches')
      .update({ status: 'ongoing' as MatchStatus })
      .eq('id', activeMatch.id)
    refresh()
  }

  const handlePoint = (scoringSide: 1 | 2) => {
    if (phase !== 'playing') return
    const cur = sets[currentSetIdx]
    const prevSnapshot: UmpireSnapshot = {
      sets: sets.map((s) => ({ ...s })),
      currentSetIdx,
      servingSide,
      leftSideTeam,
      game3Switched,
      positions: { ...positions },
      callout,
    }
    setHistory((h) => [...h, prevSnapshot])

    const nextP1 = Math.min(30, scoringSide === 1 ? cur.p1 + 1 : cur.p1)
    const nextP2 = Math.min(30, scoringSide === 2 ? cur.p2 + 1 : cur.p2)
    const nextSets = sets.map((s, idx) =>
      idx === currentSetIdx ? { p1: nextP1, p2: nextP2 } : s
    )
    setSets(nextSets)

    // Aturan posisi servis ganda: jika pihak yang servis menang poin, mereka bertukar kotak
    const nextPositions = { ...positions }
    if (scoringSide === servingSide) {
      if (scoringSide === 1) {
        ;[nextPositions.side1Right, nextPositions.side1Left] = [
          nextPositions.side1Left,
          nextPositions.side1Right,
        ]
      } else {
        ;[nextPositions.side2Right, nextPositions.side2Left] = [
          nextPositions.side2Left,
          nextPositions.side2Right,
        ]
      }
    }
    setPositions(nextPositions)

    const isServiceOver = scoringSide !== servingSide
    setServingSide(scoringSide)

    const winnerOfSet = isSetWon(nextP1, nextP2)
    const serverScore = scoringSide === 1 ? nextP1 : nextP2
    const receiverScore = scoringSide === 1 ? nextP2 : nextP1

    if (winnerOfSet) {
      const setsWon1 = nextSets.filter((s) => isSetWon(s.p1, s.p2) === 1).length
      const setsWon2 = nextSets.filter((s) => isSetWon(s.p1, s.p2) === 2).length
      if (setsWon1 === 2 || setsWon2 === 2 || currentSetIdx >= 2) {
        setCallout(`Game & Match (${nextP1} - ${nextP2})`)
        setPhase('summary')
      } else {
        setCallout(`Game ${currentSetIdx + 1} selesai (${nextP1} - ${nextP2})`)
        setIntervalKind('between_games')
        setIntervalSeconds(120)
        setPhase('interval')
      }
    } else if (serverScore === 11 && receiverScore < 11) {
      if (currentSetIdx === 2 && !game3Switched) {
        setGame3Switched(true)
        setLeftSideTeam((prev) => (prev === 1 ? 2 : 1))
        setCallout(`11, ${receiverScore}, Interval — Pindah Sisi`)
      } else {
        setCallout(`11, ${receiverScore}, Interval`)
      }
      setIntervalKind('midgame')
      setIntervalSeconds(60)
      setPhase('interval')
    } else if (serverScore === 20) {
      setCallout(`20 game point ${receiverScore}`)
    } else if (serverScore === receiverScore) {
      setCallout(`${serverScore} all`)
    } else if (isServiceOver) {
      setCallout(`Service over, ${serverScore}, ${receiverScore}`)
    } else {
      setCallout(`${serverScore}, ${receiverScore}`)
    }

    void syncLiveScore(nextSets)
  }

  const handleUndo = () => {
    if (history.length === 0) return
    const last = history[history.length - 1]
    setHistory((h) => h.slice(0, -1))
    setSets(last.sets)
    setCurrentSetIdx(last.currentSetIdx)
    setServingSide(last.servingSide)
    setLeftSideTeam(last.leftSideTeam)
    setGame3Switched(last.game3Switched)
    setPositions(last.positions)
    setCallout(last.callout)
    setPhase('playing')
    void syncLiveScore(last.sets)
  }

  const swapCourtSides = () => {
    setLeftSideTeam((prev) => (prev === 1 ? 2 : 1))
  }

  const handleContinueFromInterval = () => {
    const label =
      intervalKind === 'between_games'
        ? `Lanjut ke Game ${currentSetIdx + 2}`
        : 'Lanjutkan Pertandingan'

    setConfirmDialog({
      title: `${label}?`,
      message: 'Apakah Anda yakin ingin melanjutkan pertandingan sekarang?',
      confirmLabel: 'Ya, Lanjutkan',
      variant: 'warning',
      onConfirm: () => {
        setIntervalSeconds(0)
        if (intervalKind === 'between_games') {
          const nextIdx = Math.min(2, currentSetIdx + 1)
          setCurrentSetIdx(nextIdx)
          // Pindah sisi lapangan otomatis saat berganti game
          setLeftSideTeam((prev) => (prev === 1 ? 2 : 1))
          setCallout(`Game ${nextIdx + 1}, pindah sisi, love all, play`)
        } else {
          setCallout(`${curSet.p1}, ${curSet.p2}, play`)
        }
        setPhase('playing')
      },
    })
  }

  const handleFinishMatch = async () => {
    if (!activeMatch) return
    const evaluated = validateAndComputeBadmintonScore(sets)
    if (!evaluated.valid || !evaluated.winnerSide) {
      setErrorMsg(evaluated.error ?? 'Skor pertandingan belum memenuhi aturan selesai.')
      return
    }

    const winnerRegId =
      evaluated.winnerSide === 1 ? activeMatch.player_1_reg_id : activeMatch.player_2_reg_id
    if (!winnerRegId) {
      setErrorMsg('Peserta pertandingan belum lengkap.')
      return
    }

    setBusy(true)
    setErrorMsg('')

    const { error } = await supabase
      .from('matches')
      .update({
        score: evaluated.formatted,
        score_detail: evaluated.detail,
        winner_reg_id: winnerRegId,
        status: 'finished',
      })
      .eq('id', activeMatch.id)

    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal menyelesaikan pertandingan: ${error.message}`)
      return
    }

    setActiveMatch(null)
    setSuccessMsg('Pertandingan selesai! Hasil otomatis direkap & pemenang dimajukan.')
    refresh()
  }

  const activeMatches = matches.filter((m) => m.status !== 'finished')
  const finishedMatches = matches.filter((m) => m.status === 'finished')
  const visibleMatches = tab === 'active' ? activeMatches : finishedMatches

  const curSet = sets[currentSetIdx]
  const currentServerScore = servingSide === 1 ? curSet.p1 : curSet.p2
  const serverIsEven = currentServerScore % 2 === 0
  const rightSideTeam: 1 | 2 = leftSideTeam === 1 ? 2 : 1

  const sideBoxes = (team: 1 | 2) =>
    team === 1
      ? { right: positions.side1Right, left: positions.side1Left }
      : { right: positions.side2Right, left: positions.side2Left }

  const leftBoxes = sideBoxes(leftSideTeam)
  const rightBoxes = sideBoxes(rightSideTeam)

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto">
      <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 mb-6">
        <h1 className="text-2xl font-bold text-white">Panel Wasit (Umpire)</h1>
        <p className="text-slate-400 text-sm mt-1">
          Pertandingan yang ditugaskan kepada Anda tampil otomatis. Setiap poin langsung tersinkron ke Live Score Publik.
        </p>
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="mb-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400 border border-emerald-500/20">
          {successMsg}
        </div>
      )}

      <div className="flex gap-2 mb-6">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'active'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-800 text-slate-300 border border-slate-700'
          }`}
        >
          Tugas Aktif ({activeMatches.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('finished')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'finished'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-800 text-slate-300 border border-slate-700'
          }`}
        >
          Riwayat Selesai ({finishedMatches.length})
        </button>
      </div>

      {loading ? (
        <p className="text-center text-slate-400 py-10">Memuat jadwal wasit...</p>
      ) : visibleMatches.length === 0 ? (
        <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
          {tab === 'active'
            ? 'Belum ada pertandingan aktif yang ditugaskan kepada Anda.'
            : 'Belum ada pertandingan yang Anda selesaikan.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleMatches.map((m) => {
            const cat = categoriesById.get(m.category_id)
            const tour = cat ? tournamentsById.get(cat.tournament_id) : undefined
            const bothReady = Boolean(m.player_1_reg_id && m.player_2_reg_id)

            return (
              <div
                key={m.id}
                className="bg-slate-800 p-5 rounded-xl border border-slate-700 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex justify-between items-center text-xs mb-2">
                    <span className="text-indigo-300 font-semibold">
                      {tour?.title ?? '-'} • {cat?.name ?? '-'} ({cat ? CATEGORY_TYPE_LABEL[cat.type] : '-'})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-medium ${
                        m.status === 'ongoing'
                          ? 'bg-amber-500/20 text-amber-300'
                          : m.status === 'finished'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {m.status === 'ongoing'
                        ? 'LIVE'
                        : m.status === 'finished'
                          ? 'Selesai'
                          : 'Terjadwal'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-400 mb-3">
                    {m.round} • Match #{m.match_number}
                    {m.court_name ? ` • ${m.court_name}` : ''}
                  </p>

                  <div className="space-y-1.5 text-sm font-semibold">
                    <div className="bg-slate-900/60 px-3 py-2 rounded-lg border border-slate-700">
                      {playerName(m, 1)}
                    </div>
                    <div className="bg-slate-900/60 px-3 py-2 rounded-lg border border-slate-700">
                      {playerName(m, 2)}
                    </div>
                  </div>

                  {m.score && (
                    <p className="text-xs text-emerald-300 mt-3 font-medium">Skor: {m.score}</p>
                  )}
                </div>

                {m.status !== 'finished' && (
                  <button
                    type="button"
                    disabled={!bothReady}
                    onClick={() => openUmpirePad(m)}
                    className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-40"
                  >
                    {m.status === 'ongoing' ? 'Lanjutkan Pimpin' : 'Start Match'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Modal Umpire Court UI */}
      {activeMatch && (
        <div className="fixed inset-0 bg-slate-950/95 flex items-center justify-center p-3 md:p-6 z-50 overflow-y-auto">
          <div className="bg-slate-900 rounded-2xl max-w-2xl w-full p-4 md:p-6 border border-slate-700 space-y-4">
            {/* Header */}
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                  {phase === 'setup'
                    ? 'Setup Lapangan'
                    : phase === 'summary'
                      ? 'Hasil Pertandingan'
                      : `Game ${currentSetIdx + 1}`}
                </span>
                <p className="text-xs text-slate-400">
                  {activeMatch.court_name || 'Lapangan'} • Shuttle: {shuttleCount}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowShuttleConfirm(true)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                >
                  🏸 +Shuttle
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMatch(null)}
                  className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                >
                  Tutup
                </button>
              </div>
            </div>

            {phase === 'setup' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs bg-slate-800/70 p-3 rounded-xl border border-slate-700">
                  <span className="text-slate-300 font-semibold">Sisi Servis Pertama:</span>
                  <div className="flex gap-3">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={servingSide === 1}
                        onChange={() => setServingSide(1)}
                      />
                      <span>{playerName(activeMatch, 1)}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={servingSide === 2}
                        onChange={() => setServingSide(2)}
                      />
                      <span>{playerName(activeMatch, 2)}</span>
                    </label>
                  </div>
                </div>

                {/* Visual Court Setup (Kiri: Atas=Kiri, Bawah=Kanan | Kanan: Atas=Kanan, Bawah=Kiri) */}
                <div className="grid grid-cols-2 gap-1 bg-slate-950 p-2 rounded-xl border-2 border-slate-700">
                  {/* Sisi Kiri Layar */}
                  <div className="space-y-1">
                    <div className="h-20 rounded-lg border bg-slate-900 border-slate-700 flex flex-col items-center justify-center p-2 text-center text-slate-300">
                      {leftBoxes.left.club && (
                        <span className="text-[10px] text-indigo-300 font-medium truncate max-w-full">
                          {leftBoxes.left.club}
                        </span>
                      )}
                      <span className="text-xs font-semibold truncate max-w-full">
                        {leftBoxes.left.name}
                      </span>
                    </div>
                    <div
                      className={`h-20 rounded-lg border flex flex-col items-center justify-center p-2 text-center ${
                        servingSide === leftSideTeam
                          ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {leftBoxes.right.club && (
                        <span className="text-[10px] text-indigo-300 font-medium truncate max-w-full">
                          {leftBoxes.right.club}
                        </span>
                      )}
                      <span className="text-xs font-semibold truncate max-w-full">
                        {leftBoxes.right.name}
                      </span>
                    </div>
                  </div>
                  {/* Sisi Kanan Layar */}
                  <div className="space-y-1">
                    <div
                      className={`h-20 rounded-lg border flex flex-col items-center justify-center p-2 text-center ${
                        servingSide === rightSideTeam
                          ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {rightBoxes.right.club && (
                        <span className="text-[10px] text-indigo-300 font-medium truncate max-w-full">
                          {rightBoxes.right.club}
                        </span>
                      )}
                      <span className="text-xs font-semibold truncate max-w-full">
                        {rightBoxes.right.name}
                      </span>
                    </div>
                    <div className="h-20 rounded-lg border bg-slate-900 border-slate-700 flex flex-col items-center justify-center p-2 text-center text-slate-300">
                      {rightBoxes.left.club && (
                        <span className="text-[10px] text-indigo-300 font-medium truncate max-w-full">
                          {rightBoxes.left.club}
                        </span>
                      )}
                      <span className="text-xs font-semibold truncate max-w-full">
                        {rightBoxes.left.name}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPositions((p) =>
                        leftSideTeam === 1
                          ? { ...p, side1Right: p.side1Left, side1Left: p.side1Right }
                          : { ...p, side2Right: p.side2Left, side2Left: p.side2Right }
                      )
                    }
                    className="rounded-lg bg-slate-800 border border-slate-700 py-2 text-xs text-slate-300"
                  >
                    ⇄ Tukar Posisi Kiri
                  </button>
                  <button
                    type="button"
                    onClick={swapCourtSides}
                    className="rounded-lg bg-indigo-600/20 border border-indigo-500/40 py-2 text-xs font-semibold text-indigo-300"
                  >
                    ⇄ Tukar Sisi (Kiri ↔ Kanan)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPositions((p) =>
                        rightSideTeam === 1
                          ? { ...p, side1Right: p.side1Left, side1Left: p.side1Right }
                          : { ...p, side2Right: p.side2Left, side2Left: p.side2Right }
                      )
                    }
                    className="rounded-lg bg-slate-800 border border-slate-700 py-2 text-xs text-slate-300"
                  >
                    ⇄ Tukar Posisi Kanan
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleStartFromSetup()}
                  className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-500 transition"
                >
                  ▶ Start Match
                </button>
              </div>
            )}

            {(phase === 'playing' || phase === 'interval') && (
              <div className="space-y-4">
                {/* Scoreboard Strip (mengikuti sisi Kiri vs Kanan layar) */}
                <div className="flex items-center justify-between bg-slate-800/80 px-4 py-3 rounded-xl border border-slate-700">
                  <div className="text-left">
                    <p className="text-xs text-slate-400 truncate max-w-[130px]">
                      {playerName(activeMatch, leftSideTeam)}
                    </p>
                    <p className="text-3xl font-black text-emerald-400 tabular-nums">
                      {leftSideTeam === 1 ? curSet.p1 : curSet.p2}
                    </p>
                  </div>
                  <div className="text-center space-y-1">
                    <span className="text-[11px] font-semibold text-amber-300 bg-amber-500/15 px-2.5 py-0.5 rounded-full">
                      {callout}
                    </span>
                    <p className="text-[11px] text-slate-400">
                      Set: {sets.map((s) => `${s.p1}-${s.p2}`).join(' | ')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400 truncate max-w-[130px]">
                      {playerName(activeMatch, rightSideTeam)}
                    </p>
                    <p className="text-3xl font-black text-emerald-400 tabular-nums">
                      {rightSideTeam === 1 ? curSet.p1 : curSet.p2}
                    </p>
                  </div>
                </div>

                {/* Visual Court + Tombol +1 sesuai sisi fisik lapangan */}
                <div className="flex items-stretch gap-2">
                  <button
                    type="button"
                    disabled={phase !== 'playing'}
                    onClick={() => handlePoint(leftSideTeam)}
                    className="w-16 md:w-20 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 transition flex flex-col items-center justify-center font-black text-xl text-white disabled:opacity-35 disabled:pointer-events-none"
                  >
                    +1
                  </button>

                  <div className="flex-1 grid grid-cols-2 gap-1 bg-slate-950 p-2 rounded-xl border-2 border-slate-700">
                    {/* Sisi Kiri (menghadap ke kanan: Kiri pemain di Atas, Kanan pemain di Bawah) */}
                    <div className="space-y-1">
                      <div
                        className={`h-20 rounded-lg border flex flex-col items-center justify-center p-2 text-center ${
                          servingSide === leftSideTeam && !serverIsEven
                            ? 'bg-rose-500/30 border-rose-400 text-rose-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        {leftBoxes.left.club && (
                          <span className="text-[10px] text-indigo-300 font-medium truncate max-w-full">
                            {leftBoxes.left.club}
                          </span>
                        )}
                        <span className="text-xs font-semibold truncate max-w-full">
                          {leftBoxes.left.name}
                        </span>
                      </div>
                      <div
                        className={`h-20 rounded-lg border flex flex-col items-center justify-center p-2 text-center ${
                          servingSide === leftSideTeam && serverIsEven
                            ? 'bg-rose-500/30 border-rose-400 text-rose-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        {leftBoxes.right.club && (
                          <span className="text-[10px] text-indigo-300 font-medium truncate max-w-full">
                            {leftBoxes.right.club}
                          </span>
                        )}
                        <span className="text-xs font-semibold truncate max-w-full">
                          {leftBoxes.right.name}
                        </span>
                      </div>
                    </div>

                    {/* Sisi Kanan (menghadap ke kiri: Kanan pemain di Atas, Kiri pemain di Bawah) */}
                    <div className="space-y-1">
                      <div
                        className={`h-20 rounded-lg border flex flex-col items-center justify-center p-2 text-center ${
                          servingSide === rightSideTeam && serverIsEven
                            ? 'bg-rose-500/30 border-rose-400 text-rose-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        {rightBoxes.right.club && (
                          <span className="text-[10px] text-indigo-300 font-medium truncate max-w-full">
                            {rightBoxes.right.club}
                          </span>
                        )}
                        <span className="text-xs font-semibold truncate max-w-full">
                          {rightBoxes.right.name}
                        </span>
                      </div>
                      <div
                        className={`h-20 rounded-lg border flex flex-col items-center justify-center p-2 text-center ${
                          servingSide === rightSideTeam && !serverIsEven
                            ? 'bg-rose-500/30 border-rose-400 text-rose-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        {rightBoxes.left.club && (
                          <span className="text-[10px] text-indigo-300 font-medium truncate max-w-full">
                            {rightBoxes.left.club}
                          </span>
                        )}
                        <span className="text-xs font-semibold truncate max-w-full">
                          {rightBoxes.left.name}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={phase !== 'playing'}
                    onClick={() => handlePoint(rightSideTeam)}
                    className="w-16 md:w-20 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 transition flex flex-col items-center justify-center font-black text-xl text-white disabled:opacity-35 disabled:pointer-events-none"
                  >
                    +1
                  </button>
                </div>

                {phase === 'interval' && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 text-center space-y-2">
                    <p className="text-xs font-semibold text-amber-300 uppercase">
                      {intervalKind === 'between_games'
                        ? 'Jeda Antar Game (2 Menit)'
                        : 'Interval Poin 11 (60 Detik)'}
                    </p>
                    {intervalKind === 'between_games' && (() => {
                      const s = sets[currentSetIdx]
                      const winSide = isSetWon(s.p1, s.p2)
                      if (!winSide) return null
                      const winName = playerName(activeMatch, winSide)
                      const high = Math.max(s.p1, s.p2)
                      const low = Math.min(s.p1, s.p2)
                      const ordinal = currentSetIdx === 0 ? 'pertama' : 'kedua'
                      return (
                        <p className="text-xs font-bold text-white bg-slate-800/80 px-3 py-2 rounded-lg border border-slate-700">
                          Game {ordinal} dimenangkan &ldquo;{winName}&rdquo;, {high} : {low}.
                        </p>
                      )
                    })()}
                    <p className="text-4xl font-black text-white tabular-nums">
                      {intervalSeconds}s
                    </p>
                    {intervalSeconds <= 20 && intervalSeconds > 0 && (
                      <p className="text-xs font-bold text-rose-300 animate-pulse">
                        20 detik terakhir! Persilakan pemain segera masuk lapangan.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleContinueFromInterval}
                      className="w-full rounded-xl bg-amber-500 text-slate-950 py-2.5 text-sm font-bold hover:bg-amber-400 transition"
                    >
                      {intervalKind === 'between_games'
                        ? `Lanjut ke Game ${currentSetIdx + 2} →`
                        : 'Lanjutkan Pertandingan →'}
                    </button>
                  </div>
                )}

                <div className="flex justify-between items-center pt-1">
                  <button
                    type="button"
                    disabled={history.length === 0}
                    onClick={handleUndo}
                    className="rounded-lg bg-slate-800 border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                  >
                    ↩ Undo
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhase('summary')}
                    className="rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30"
                  >
                    Rekap & Selesai
                  </button>
                </div>
              </div>
            )}

            {phase === 'summary' && (() => {
              const nonZeroSets = sets.filter((s, i) => i < 2 || s.p1 > 0 || s.p2 > 0)
              const setsWon1 = nonZeroSets.filter((s) => isSetWon(s.p1, s.p2) === 1).length
              const setsWon2 = nonZeroSets.filter((s) => isSetWon(s.p1, s.p2) === 2).length
              const matchWinnerSide: 1 | 2 | null =
                setsWon1 > setsWon2 ? 1 : setsWon2 > setsWon1 ? 2 : null
              const matchWinnerName = matchWinnerSide
                ? playerName(activeMatch, matchWinnerSide)
                : '-'
              const formattedWithColon = nonZeroSets
                .map((s) =>
                  matchWinnerSide === 2 ? `${s.p2} : ${s.p1}` : `${s.p1} : ${s.p2}`
                )
                .join(' | ')

              return (
                <div className="space-y-4">
                  <div className="bg-slate-800/80 p-5 rounded-xl border border-slate-700 text-center space-y-3">
                    <p className="text-xs text-amber-300 font-semibold uppercase">
                      Ringkasan Pertandingan
                    </p>
                    <h3 className="text-base font-bold text-white">
                      {playerName(activeMatch, 1)} vs {playerName(activeMatch, 2)}
                    </h3>
                    <p className="text-sm font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3">
                      Pertandingan ini dimenangkan &ldquo;{matchWinnerName}&rdquo;{' '}
                      {formattedWithColon}. Selesai.
                    </p>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      disabled={history.length === 0}
                      onClick={handleUndo}
                      className="rounded-xl bg-slate-800 border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-300"
                    >
                      ↩ Undo
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleFinishMatch()}
                      className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-500 transition disabled:opacity-50"
                    >
                      {busy ? 'Menyimpan...' : '✓ Finish & Simpan Hasil'}
                    </button>
                  </div>
                </div>
              )
            })()}
          </div>
        </div>
      )}
      {/* Modal Konfirmasi Tambah Shuttlecock */}
      {showShuttleConfirm && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-[60]">
          <div className="bg-slate-800 rounded-xl max-w-sm w-full p-5 border border-slate-700 space-y-4">
            <h3 className="text-base font-bold text-white">Tambah Jumlah Shuttlecock?</h3>
            <p className="text-xs text-slate-300">
              Apakah Anda yakin ingin menambah hitungan shuttlecock menjadi{' '}
              <strong className="text-white">{shuttleCount + 1}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowShuttleConfirm(false)}
                className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setShuttleCount((c) => c + 1)
                  setShowShuttleConfirm(false)
                }}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Ya, Tambah
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  )
}
