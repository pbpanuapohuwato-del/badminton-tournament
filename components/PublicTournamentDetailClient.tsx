'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import type { Tables, TournamentStatus } from '@/utils/database.types'
import { CATEGORY_TYPE_LABEL, TOURNAMENT_FORMAT_LABEL } from '@/utils/tournamentHelpers'
import {
  SHUTTLECOCK_POLICY_LABEL,
  buildWhatsAppUrl,
  formatIndonesianDate,
  formatRupiah,
  normalizeExternalUrl,
  parseTournamentPublicInfo,
} from '@/utils/tournamentInfo'
import { parseDrawSettings, shortRoundCode } from '@/utils/bracketEngine'
import { exportDrawToPdf, exportScheduleToPdf } from '@/utils/pdfExport'
import BracketAndScheduleView from '@/components/BracketAndScheduleView'
import ThemeToggle from '@/components/ThemeToggle'

type PublicParticipant = Tables<'public_verified_participants'>
type PublicMatchRow = Tables<'public_tournament_matches'>
type PublicGroupRow = Tables<'public_tournament_groups'>
type PublicGroupMemberRow = Tables<'public_tournament_group_members'>

type SectionTab =
  | 'all_info'
  | 'identity'
  | 'categories'
  | 'registration'
  | 'technical'
  | 'spectators'
  | 'participants'
  | 'draw'
  | 'schedule'

const STATUS_BADGE: Record<TournamentStatus, { label: string; style: string }> = {
  draft: {
    label: 'Akan Datang',
    style:
      'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600',
  },
  registration: {
    label: 'Pendaftaran Dibuka',
    style: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30',
  },
  ongoing: {
    label: 'Sedang Berlangsung',
    style: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30',
  },
  completed: {
    label: 'Selesai',
    style:
      'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600',
  },
}

function Avatar({
  name,
  photoUrl,
  size = 'md',
}: {
  name: string | null
  photoUrl: string | null
  size?: 'sm' | 'md'
}) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?'
  const dim = size === 'sm' ? 'w-8 h-8 text-xs' : 'w-11 h-11 text-sm'
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name ?? 'Atlet'}
        className={`${dim} rounded-full object-cover border border-slate-600 shrink-0`}
      />
    )
  }
  return (
    <div
      className={`${dim} rounded-full bg-indigo-600/25 border border-indigo-500/40 flex items-center justify-center font-bold text-indigo-300 shrink-0`}
    >
      {initial}
    </div>
  )
}

function SectionCard({
  number,
  title,
  subtitle,
  children,
}: {
  number: string
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <section className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden shadow-sm">
      <div className="px-5 py-4 border-b border-slate-700/80 bg-slate-900/60 flex items-center gap-3">
        <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
          {number}
        </span>
        <div>
          <h2 className="text-base font-bold text-white leading-tight">{title}</h2>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>
      </div>
      <div className="p-5 space-y-4">{children}</div>
    </section>
  )
}

function InfoRow({
  label,
  value,
  multiline = false,
}: {
  label: string
  value?: string | null
  multiline?: boolean
}) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p
        className={`text-sm text-white ${
          multiline ? 'whitespace-pre-line leading-relaxed' : ''
        }`}
      >
        {value?.trim() || <span className="text-slate-500 italic">Belum ditentukan panitia</span>}
      </p>
    </div>
  )
}

function localDateKey(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function localTimeHHMM(iso: string | null): string {
  if (!iso) return '--:--'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '--:--'
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function formatDayTabLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const dt = new Date(y, (m || 1) - 1, d || 1)
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt)
}

function formatDayFullHeader(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const dt = new Date(y, (m || 1) - 1, d || 1)
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt)
}

export default function PublicTournamentDetailClient({
  tournament,
  categories,
  participants,
  publicMatches = [],
  publicGroups = [],
  publicGroupMembers = [],
  appTitle,
  logoUrl,
}: {
  tournament: Tables<'tournaments'>
  categories: Tables<'categories'>[]
  participants: PublicParticipant[]
  publicMatches?: PublicMatchRow[]
  publicGroups?: PublicGroupRow[]
  publicGroupMembers?: PublicGroupMemberRow[]
  appTitle: string
  logoUrl: string | null
}) {
  const [activeTab, setActiveTab] = useState<SectionTab>('all_info')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    categories[0]?.id ?? 'all'
  )
  const [search, setSearch] = useState('')
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null)
  const [exportingPdf, setExportingPdf] = useState(false)

  // State khusus tab Bagan (Draw) Publik
  const [drawCategoryId, setDrawCategoryId] = useState<string>(categories[0]?.id ?? '')

  // State khusus tab Jadwal Pertandingan Publik (Per Hari + Filter)
  const [scheduleCatFilter, setScheduleCatFilter] = useState<string>('all')
  const [scheduleCourtFilter, setScheduleCourtFilter] = useState<string>('all')
  const [scheduleSearch, setScheduleSearch] = useState<string>('')

  const info = parseTournamentPublicInfo(tournament.public_info)
  const status = (tournament.status ?? 'draft') as TournamentStatus
  const statusMeta = STATUS_BADGE[status]

  const mapsHref = normalizeExternalUrl(info.google_maps_url)
  const externalRegHref = normalizeExternalUrl(info.external_registration_url)
  const liveStreamHref = normalizeExternalUrl(info.live_stream_url)
  const wa1Href = buildWhatsAppUrl(info.contact_person_1_phone, tournament.title)
  const wa2Href = buildWhatsAppUrl(info.contact_person_2_phone, tournament.title)

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  )

  const participantsById = useMemo(() => {
    const map = new Map<string, PublicParticipant>()
    for (const p of participants) {
      if (p.id) map.set(p.id, p)
    }
    return map
  }, [participants])

  // Bangun peta aman (tanpa data privat) untuk BracketAndScheduleView & PDF Export
  const { safeMatches, safeGroups, safeGroupMembers, safeRegsById, safeAthletesById } =
    useMemo(() => {
      const mList: Tables<'matches'>[] = publicMatches
        .filter((m): m is PublicMatchRow & { id: string; category_id: string } =>
          Boolean(m.id && m.category_id)
        )
        .map((m) => ({
          id: m.id,
          category_id: m.category_id,
          group_id: m.group_id,
          stage: m.stage ?? 'knockout',
          round: m.round ?? 'Round 1',
          round_number: m.round_number ?? 1,
          match_number: m.match_number ?? 1,
          next_match_id: m.next_match_id,
          next_slot: m.next_slot,
          player_1_reg_id: m.player_1_reg_id,
          player_2_reg_id: m.player_2_reg_id,
          winner_reg_id: m.winner_reg_id,
          is_bye: Boolean(m.is_bye),
          court_name: m.court_name,
          scheduled_time: m.scheduled_time,
          status: m.status ?? 'scheduled',
          score: m.score,
          score_detail: m.score_detail,
          referee_id: null,
          created_at: m.created_at ?? '',
        }))

      const gList: Tables<'groups'>[] = publicGroups
        .filter((g): g is PublicGroupRow & { id: string; category_id: string; name: string } =>
          Boolean(g.id && g.category_id && g.name)
        )
        .map((g) => ({
          id: g.id,
          category_id: g.category_id,
          name: g.name,
          group_order: g.group_order ?? 1,
          created_at: g.created_at ?? '',
        }))

      const gmList: Tables<'group_members'>[] = publicGroupMembers
        .filter(
          (gm): gm is PublicGroupMemberRow & {
            id: string
            group_id: string
            registration_id: string
          } => Boolean(gm.id && gm.group_id && gm.registration_id)
        )
        .map((gm) => ({
          id: gm.id,
          group_id: gm.group_id,
          registration_id: gm.registration_id,
          seed: gm.seed,
          created_at: gm.created_at ?? '',
        }))

      const regMap = new Map<string, Tables<'registrations'>>()
      const athMap = new Map<string, Tables<'athletes'>>()

      for (const p of participants) {
        if (!p.id || !p.category_id) continue
        const a1Id = p.player_1_name ? `${p.id}__p1` : null
        const a2Id = p.player_2_name ? `${p.id}__p2` : null

        if (a1Id && p.player_1_name) {
          athMap.set(a1Id, {
            id: a1Id,
            full_name: p.player_1_name,
            nickname: p.player_1_nickname,
            club_name: p.player_1_club ?? p.club_name,
            photo_url: p.player_1_photo,
            gender: 'M',
            birth_date: '',
            birth_place: null,
            pbsi_id: null,
            nik: null,
            ktp_address: null,
            domicile_address: null,
            ktp_photo_url: null,
            domicile_doc_url: null,
            sk_doc_url: null,
            other_doc_url: null,
            other_doc_label: null,
            club_id: null,
            club_admin_id: null,
            user_id: null,
            created_by: null,
            created_at: '',
          })
        }

        if (a2Id && p.player_2_name) {
          athMap.set(a2Id, {
            id: a2Id,
            full_name: p.player_2_name,
            nickname: p.player_2_nickname,
            club_name: p.player_2_club ?? p.club_name,
            photo_url: p.player_2_photo,
            gender: 'M',
            birth_date: '',
            birth_place: null,
            pbsi_id: null,
            nik: null,
            ktp_address: null,
            domicile_address: null,
            ktp_photo_url: null,
            domicile_doc_url: null,
            sk_doc_url: null,
            other_doc_url: null,
            other_doc_label: null,
            club_id: null,
            club_admin_id: null,
            user_id: null,
            created_by: null,
            created_at: '',
          })
        }

        regMap.set(p.id, {
          id: p.id,
          category_id: p.category_id,
          athlete_1_id: a1Id,
          athlete_2_id: a2Id,
          team_name: p.team_name,
          club_name: p.club_name,
          seed: p.seed,
          source: 'admin',
          status: 'verified',
          payment_status: 'paid',
          rejection_reason: null,
          submitted_by: null,
          verified_by: null,
          verified_at: null,
          created_at: p.created_at ?? '',
        })
      }

      return {
        safeMatches: mList,
        safeGroups: gList,
        safeGroupMembers: gmList,
        safeRegsById: regMap,
        safeAthletesById: athMap,
      }
    }, [publicMatches, publicGroups, publicGroupMembers, participants])

  const allCategoryMatchesByCatId = useMemo(() => {
    const map = new Map<string, Tables<'matches'>[]>()
    for (const m of safeMatches) {
      const list = map.get(m.category_id) ?? []
      list.push(m)
      map.set(m.category_id, list)
    }
    return map
  }, [safeMatches])

  const totalRoundsByCatId = useMemo(() => {
    const map = new Map<string, number>()
    for (const [catId, list] of allCategoryMatchesByCatId.entries()) {
      const koRounds = new Set(list.filter((m) => m.stage === 'knockout').map((m) => m.round_number))
      map.set(catId, koRounds.size)
    }
    return map
  }, [allCategoryMatchesByCatId])

  // Data untuk Tab Bagan (Draw) Publik
  const activeDrawCategory = useMemo(() => {
    const raw = categoriesById.get(drawCategoryId) ?? categories[0]
    if (!raw) return undefined
    // Pastikan kolom sensitif (Member ID / DOB) tidak tampil di halaman publik
    const parsed = parseDrawSettings(raw.draw_settings, raw.name, tournament.location ?? '')
    return {
      ...raw,
      draw_settings: {
        ...parsed,
        columns: {
          club: parsed.columns.club,
          member_id: false,
          birth_date: false,
        },
      },
    }
  }, [categoriesById, drawCategoryId, categories, tournament.location])

  const drawCategoryMatches = useMemo(
    () => (activeDrawCategory ? allCategoryMatchesByCatId.get(activeDrawCategory.id) ?? [] : []),
    [activeDrawCategory, allCategoryMatchesByCatId]
  )
  const drawCategoryGroups = useMemo(
    () =>
      activeDrawCategory ? safeGroups.filter((g) => g.category_id === activeDrawCategory.id) : [],
    [activeDrawCategory, safeGroups]
  )
  const drawCategoryGroupMembers = useMemo(() => {
    const gIds = new Set(drawCategoryGroups.map((g) => g.id))
    return safeGroupMembers.filter((gm) => gIds.has(gm.group_id))
  }, [drawCategoryGroups, safeGroupMembers])

  // Data untuk Tab Jadwal Pertandingan Publik (Per Hari)
  const scheduledNonByeMatches = useMemo(
    () => safeMatches.filter((m) => !m.is_bye && Boolean(m.scheduled_time)),
    [safeMatches]
  )

  const scheduleDays = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of scheduledNonByeMatches) {
      if (!m.scheduled_time) continue
      const key = localDateKey(m.scheduled_time)
      if (!key) continue
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([dateKey, count], idx) => ({
        dateKey,
        dayNumber: idx + 1,
        count,
      }))
  }, [scheduledNonByeMatches])

  const defaultDayKey = useMemo(() => {
    if (scheduleDays.length === 0) return 'all'
    const todayKey = localDateKey(new Date().toISOString())
    const matchToday = scheduleDays.find((d) => d.dateKey === todayKey)
    return matchToday ? matchToday.dateKey : scheduleDays[0].dateKey
  }, [scheduleDays])

  const [selectedScheduleDay, setSelectedScheduleDay] = useState<string>('')
  const effectiveScheduleDay = selectedScheduleDay || defaultDayKey

  const scheduleCourts = useMemo(() => {
    const set = new Set<string>()
    for (const m of scheduledNonByeMatches) {
      if (m.court_name?.trim()) set.add(m.court_name.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }))
  }, [scheduledNonByeMatches])

  const participantLabel = (regId: string | null) => {
    if (!regId) return { name: 'TBD', club: '', p1Photo: null as string | null, p2Photo: null as string | null, p1Name: null as string | null, p2Name: null as string | null }
    const p = participantsById.get(regId)
    if (!p) return { name: 'TBD', club: '', p1Photo: null, p2Photo: null, p1Name: null, p2Name: null }
    if (p.category_type === 'team') {
      return {
        name: p.team_name || 'Regu',
        club: p.club_name || '',
        p1Photo: null,
        p2Photo: null,
        p1Name: p.team_name,
        p2Name: null,
      }
    }
    if (p.category_type === 'double' && p.player_1_name && p.player_2_name) {
      return {
        name: `${p.player_1_name} & ${p.player_2_name}`,
        club: p.club_name || p.player_1_club || '',
        p1Photo: p.player_1_photo,
        p2Photo: p.player_2_photo,
        p1Name: p.player_1_name,
        p2Name: p.player_2_name,
      }
    }
    return {
      name: p.player_1_name || 'Atlet',
      club: p.club_name || p.player_1_club || '',
      p1Photo: p.player_1_photo,
      p2Photo: null,
      p1Name: p.player_1_name,
      p2Name: null,
    }
  }

  const filteredScheduleMatches = useMemo(() => {
    const q = scheduleSearch.trim().toLowerCase()
    return scheduledNonByeMatches
      .filter((m) => {
        if (
          effectiveScheduleDay !== 'all' &&
          m.scheduled_time &&
          localDateKey(m.scheduled_time) !== effectiveScheduleDay
        ) {
          return false
        }
        if (scheduleCatFilter !== 'all' && m.category_id !== scheduleCatFilter) return false
        if (
          scheduleCourtFilter !== 'all' &&
          (m.court_name?.trim() ?? '') !== scheduleCourtFilter
        ) {
          return false
        }
        if (!q) return true
        const cat = categoriesById.get(m.category_id)
        const s1 = participantLabel(m.player_1_reg_id)
        const s2 = participantLabel(m.player_2_reg_id)
        return (
          s1.name.toLowerCase().includes(q) ||
          s1.club.toLowerCase().includes(q) ||
          s2.name.toLowerCase().includes(q) ||
          s2.club.toLowerCase().includes(q) ||
          (cat?.name ?? '').toLowerCase().includes(q) ||
          `#${m.match_number}`.includes(q) ||
          (m.court_name ?? '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        const ta = a.scheduled_time ? new Date(a.scheduled_time).getTime() : Number.MAX_SAFE_INTEGER
        const tb = b.scheduled_time ? new Date(b.scheduled_time).getTime() : Number.MAX_SAFE_INTEGER
        if (ta !== tb) return ta - tb
        const ca = (a.court_name ?? '').localeCompare(b.court_name ?? '', 'id', { numeric: true })
        if (ca !== 0) return ca
        return a.match_number - b.match_number
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    scheduledNonByeMatches,
    effectiveScheduleDay,
    scheduleCatFilter,
    scheduleCourtFilter,
    scheduleSearch,
    categoriesById,
    participantsById,
  ])

  // Kelompokkan jadwal berdasarkan (Tanggal -> Jam Mulai)
  const groupedScheduleByDayAndTime = useMemo(() => {
    const dayMap = new Map<string, Map<string, Tables<'matches'>[]>>()
    for (const m of filteredScheduleMatches) {
      if (!m.scheduled_time) continue
      const dKey = localDateKey(m.scheduled_time)
      const tKey = localTimeHHMM(m.scheduled_time)
      let timeMap = dayMap.get(dKey)
      if (!timeMap) {
        timeMap = new Map()
        dayMap.set(dKey, timeMap)
      }
      const list = timeMap.get(tKey) ?? []
      list.push(m)
      timeMap.set(tKey, list)
    }
    return Array.from(dayMap.entries()).map(([dateKey, timeMap]) => ({
      dateKey,
      slots: Array.from(timeMap.entries()),
    }))
  }, [filteredScheduleMatches])

  const handlePublicDownloadDrawPdf = async () => {
    if (!activeDrawCategory || drawCategoryMatches.length === 0) return
    setExportingPdf(true)
    try {
      await exportDrawToPdf({
        tournament,
        category: activeDrawCategory,
        groups: drawCategoryGroups,
        groupMembers: drawCategoryGroupMembers,
        matches: drawCategoryMatches,
        registrationsById: safeRegsById,
        athletesById: safeAthletesById,
        logoUrl,
        appTitle,
      })
    } finally {
      setExportingPdf(false)
    }
  }

  const handlePublicDownloadSchedulePdf = async () => {
    if (scheduledNonByeMatches.length === 0) return
    setExportingPdf(true)
    try {
      const targetMatches =
        scheduleCatFilter === 'all'
          ? scheduledNonByeMatches
          : scheduledNonByeMatches.filter((m) => m.category_id === scheduleCatFilter)
      await exportScheduleToPdf({
        tournament,
        categoriesById,
        matches: targetMatches,
        allCategoryMatchesByCatId,
        registrationsById: safeRegsById,
        athletesById: safeAthletesById,
        filterDateKey: effectiveScheduleDay === 'all' ? '' : effectiveScheduleDay,
        includeUnscheduled: false,
        logoUrl,
        appTitle,
      })
    } finally {
      setExportingPdf(false)
    }
  }

  const visibleParticipants = participants.filter((p) => {
    if (selectedCategoryId !== 'all' && p.category_id !== selectedCategoryId) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      (p.player_1_name ?? '').toLowerCase().includes(q) ||
      (p.player_2_name ?? '').toLowerCase().includes(q) ||
      (p.team_name ?? '').toLowerCase().includes(q) ||
      (p.club_name ?? '').toLowerCase().includes(q)
    )
  })

  const showSection = (
    sec: Exclude<SectionTab, 'all_info' | 'participants' | 'draw' | 'schedule'>
  ) => activeTab === 'all_info' || activeTab === sec

  const tabs: { key: SectionTab; label: string }[] = [
    { key: 'all_info', label: '✨ Ringkasan Lengkap' },
    { key: 'identity', label: '1. Identitas & Waktu' },
    { key: 'categories', label: '2. Kategori & Sistem' },
    { key: 'registration', label: '3. Pendaftaran' },
    { key: 'technical', label: '4. Teknis & Hadiah' },
    { key: 'spectators', label: '5. Info Penonton' },
    { key: 'participants', label: `👥 Peserta Sah (${participants.length})` },
    ...(tournament.is_draw_published ? [{ key: 'draw' as const, label: '🌳 Bagan (Draw)' }] : []),
    ...(tournament.is_schedule_published
      ? [{ key: 'schedule' as const, label: '📅 Jadwal Pertandingan' }]
      : []),
  ]

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Bar Navigasi */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt="Logo"
                className="w-8 h-8 rounded-lg object-cover bg-white border border-slate-600"
              />
            )}
            <Link href="/" className="text-xs font-semibold text-indigo-400 hover:underline">
              ← Kembali ke {appTitle}
            </Link>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <ThemeToggle compact />
            <Link
              href="/live"
              className="rounded-lg bg-emerald-600/15 border border-emerald-500/30 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 transition"
            >
              ● Live Score
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-slate-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-600 transition"
            >
              🖨 Cetak Info
            </button>
          </div>
        </div>

        {/* Hero Beranda Turnamen */}
        <header className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden shadow-md">
          <div className="p-6 md:p-7 flex flex-col lg:flex-row gap-6 items-start justify-between">
            <div className="flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-xs px-3 py-1 rounded-full font-semibold ${statusMeta.style}`}
                >
                  {statusMeta.label}
                </span>
                {info.registration_deadline && (
                  <span className="text-xs px-3 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-medium">
                    ⏳ Tutup Daftar: {formatIndonesianDate(info.registration_deadline)}
                  </span>
                )}
              </div>

              <div>
                <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
                  {tournament.title}
                </h1>
                {tournament.description && (
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    {tournament.description}
                  </p>
                )}
              </div>

              {/* 4 Quick Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl bg-slate-900/60 border border-slate-700/80 p-3.5">
                  <p className="text-[11px] text-slate-400 font-semibold uppercase">
                    📅 Tanggal & Waktu
                  </p>
                  <p className="text-sm font-bold text-white mt-0.5">
                    {formatIndonesianDate(tournament.start_date)} –{' '}
                    {formatIndonesianDate(tournament.end_date)}
                  </p>
                  {info.daily_start_time && (
                    <p className="text-xs text-slate-400 mt-0.5">⏰ {info.daily_start_time}</p>
                  )}
                </div>

                <div className="rounded-xl bg-slate-900/60 border border-slate-700/80 p-3.5">
                  <p className="text-[11px] text-slate-400 font-semibold uppercase">
                    📍 Lokasi (Venue)
                  </p>
                  <p className="text-sm font-bold text-white mt-0.5">
                    {tournament.location || 'Lokasi menyusul'}
                  </p>
                  {mapsHref && (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-indigo-400 hover:underline mt-0.5 inline-block print:hidden"
                    >
                      🗺️ Buka di Google Maps →
                    </a>
                  )}
                </div>

                <div className="rounded-xl bg-slate-900/60 border border-slate-700/80 p-3.5">
                  <p className="text-[11px] text-slate-400 font-semibold uppercase">
                    🏆 Total Hadiah
                  </p>
                  <p className="text-sm font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                    {info.total_prize_pool || `${categories.length} Kategori Dipertandingkan`}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-900/60 border border-slate-700/80 p-3.5">
                  <p className="text-[11px] text-slate-400 font-semibold uppercase">
                    🎟️ Tiket Penonton (HTM)
                  </p>
                  <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {info.htm_price_note ||
                      (info.htm_type === 'free' ? 'Gratis untuk umum' : 'Berbayar')}
                  </p>
                </div>
              </div>

              {/* Tombol Aksi Utama (Termasuk Bagan & Jadwal jika sudah di-share publik!) */}
              <div className="flex flex-wrap gap-2.5 pt-2 print:hidden">
                {status === 'registration' && (
                  <Link
                    href="/login"
                    className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-500 transition shadow-sm"
                  >
                    ✍️ Daftar Turnamen Sekarang
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('participants')}
                  className="rounded-xl bg-slate-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-600 transition"
                >
                  👥 Lihat Peserta Sah ({participants.length})
                </button>
                {tournament.is_draw_published && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('draw')}
                    className="rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 transition shadow-sm"
                  >
                    🌳 Lihat Bagan (Draw)
                  </button>
                )}
                {tournament.is_schedule_published && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('schedule')}
                    className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition shadow-sm"
                  >
                    📅 Jadwal Pertandingan
                  </button>
                )}
                {wa1Href && (
                  <a
                    href={wa1Href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-emerald-600/15 border border-emerald-500/30 px-4 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 transition"
                  >
                    💬 Hubungi Panitia
                  </a>
                )}
              </div>
            </div>

            {/* Poster Turnamen (jika diunggah panitia) */}
            {info.poster_url && (
              <div className="w-full lg:w-72 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxImage({
                      url: info.poster_url,
                      title: `Poster ${tournament.title}`,
                    })
                  }
                  className="group relative block w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-lg"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={info.poster_url}
                    alt={`Poster ${tournament.title}`}
                    className="w-full max-h-96 object-cover group-hover:scale-[1.02] transition"
                  />
                  <span className="absolute bottom-2 right-2 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white! print:hidden">
                    🔍 Perbesar Poster
                  </span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Tab Navigasi 5 Pilar + Peserta Sah + Bagan (Draw) + Jadwal Pertandingan */}
        <div className="flex overflow-x-auto gap-2 pb-1 print:hidden">
          {tabs.map((tab) => {
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* KONTEN 5 PILAR INFORMASI TURNAMEN */}
        {activeTab !== 'participants' &&
          activeTab !== 'draw' &&
          activeTab !== 'schedule' && (
            <div className="space-y-6">
              {/* PILAR 1: IDENTITAS & WAKTU PELAKSANAAN */}
              {showSection('identity') && (
                <SectionCard
                  number="1"
                  title="Identitas & Waktu Pelaksanaan"
                  subtitle="Jadwal resmi pertandingan, nama GOR, alamat lengkap, dan petunjuk lokasi"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <InfoRow label="Nama Turnamen" value={tournament.title} />
                    <InfoRow
                      label="Tanggal Pelaksanaan"
                      value={`${formatIndonesianDate(
                        tournament.start_date
                      )} s/d ${formatIndonesianDate(tournament.end_date)}`}
                    />
                    <InfoRow
                      label="Jam Mulai Pertandingan Harian"
                      value={info.daily_start_time}
                    />
                    <InfoRow label="Lokasi / Nama GOR (Venue)" value={tournament.location} />
                  </div>

                  <InfoRow label="Alamat Lengkap Venue" value={info.venue_address} multiline />

                  {mapsHref && (
                    <div className="pt-1 print:hidden">
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600/15 border border-indigo-500/30 px-4 py-2.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/25 transition"
                      >
                        🗺️ Petunjuk Arah via Google Maps →
                      </a>
                    </div>
                  )}
                </SectionCard>
              )}

              {/* PILAR 2: KATEGORI & SISTEM PERTANDINGAN */}
              {showSection('categories') && (
                <SectionCard
                  number="2"
                  title="Kategori & Sistem Pertandingan"
                  subtitle="Daftar nomor yang dipertandingkan, kelompok umur/level, serta aturan sistem skor"
                >
                  {categories.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Daftar Kategori Resmi Terbuka ({categories.length})
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {categories.map((c) => {
                          const verifiedCount = participants.filter(
                            (p) => p.category_id === c.id
                          ).length
                          return (
                            <div
                              key={c.id}
                              className="rounded-xl bg-slate-900/60 border border-slate-700/80 p-4 flex flex-col justify-between gap-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h3 className="text-sm font-bold text-white">{c.name}</h3>
                                  <p className="text-xs text-slate-400 mt-0.5">
                                    {CATEGORY_TYPE_LABEL[c.type]} •{' '}
                                    {TOURNAMENT_FORMAT_LABEL[c.format]}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 px-2.5 py-0.5 text-[11px] font-semibold">
                                  {formatRupiah(c.registration_fee)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-700/60 pt-2">
                                <span>
                                  Peserta Sah:{' '}
                                  <strong className="text-white">{verifiedCount}</strong>
                                  {c.max_participants ? ` / ${c.max_participants}` : ''}
                                </span>
                                <div className="flex items-center gap-3 print:hidden">
                                  {tournament.is_draw_published && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDrawCategoryId(c.id)
                                        setActiveTab('draw')
                                      }}
                                      className="text-sky-600 dark:text-sky-400 hover:underline font-semibold"
                                    >
                                      Lihat Bagan
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCategoryId(c.id)
                                      setActiveTab('participants')
                                    }}
                                    className="text-indigo-400 hover:underline font-semibold"
                                  >
                                    Lihat Peserta →
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                    {info.events_summary && (
                      <InfoRow
                        label="Nomor yang Dipertandingkan"
                        value={info.events_summary}
                        multiline
                      />
                    )}
                    <InfoRow
                      label="Kelompok Umur / Tingkat Kemampuan"
                      value={info.age_and_level}
                      multiline
                    />
                    <InfoRow
                      label="Sistem Pertandingan & Sistem Skor"
                      value={info.match_system_and_scoring}
                      multiline
                    />
                  </div>
                </SectionCard>
              )}

              {/* PILAR 3: INFORMASI PENDAFTARAN */}
              {showSection('registration') && (
                <SectionCard
                  number="3"
                  title="Informasi Pendaftaran"
                  subtitle="Biaya, metode pembayaran (Transfer / QRIS), syarat peserta, batas waktu & kontak panitia"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <InfoRow
                      label="Batas Waktu Pendaftaran (Deadline)"
                      value={
                        info.registration_deadline
                          ? formatIndonesianDate(info.registration_deadline)
                          : ''
                      }
                    />
                    <InfoRow label="Kuota Peserta / Pasangan" value={info.quota_note} />
                    <InfoRow
                      label="Biaya Pendaftaran"
                      value={info.registration_fee_note}
                      multiline
                    />
                    <InfoRow
                      label="Metode Pembayaran (Rekening / Bank)"
                      value={info.bank_account_info}
                      multiline
                    />
                  </div>

                  {info.qris_image_url && (
                    <div className="rounded-xl bg-slate-900/60 border border-slate-700 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxImage({
                            url: info.qris_image_url,
                            title: `QRIS Pembayaran ${tournament.title}`,
                          })
                        }
                        className="shrink-0 rounded-xl bg-white p-2 border border-slate-300 shadow-sm hover:opacity-95 transition"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={info.qris_image_url}
                          alt="QRIS Pembayaran"
                          className="w-32 h-32 object-contain"
                        />
                      </button>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-white">Pembayaran via QRIS</p>
                        <p className="text-xs text-slate-400">
                          Klik gambar QRIS untuk memperbesar dan memindai menggunakan aplikasi
                          mobile banking atau e-wallet, lalu simpan bukti pembayaran untuk
                          verifikasi panitia.
                        </p>
                      </div>
                    </div>
                  )}

                  <InfoRow
                    label="Syarat Peserta (Usia, Domisili & Status Atlet)"
                    value={info.participant_requirements}
                    multiline
                  />

                  <InfoRow
                    label="Cara Pendaftaran"
                    value={
                      info.registration_guide ||
                      'Pendaftaran dilakukan melalui akun PB pada aplikasi ini, kemudian diverifikasi oleh panitia.'
                    }
                    multiline
                  />

                  <div className="flex flex-wrap gap-3 pt-2 print:hidden">
                    {status === 'registration' && (
                      <Link
                        href="/login"
                        className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 transition"
                      >
                        ✍️ Daftar Mandiri di Aplikasi
                      </Link>
                    )}
                    {externalRegHref && (
                      <a
                        href={externalRegHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl bg-slate-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-600 transition"
                      >
                        🔗 Buka Formulir Eksternal →
                      </a>
                    )}
                    {wa1Href && (
                      <a
                        href={wa1Href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                      >
                        💬 WA {info.contact_person_1_name || 'Panitia 1'} (
                        {info.contact_person_1_phone})
                      </a>
                    )}
                    {wa2Href && (
                      <a
                        href={wa2Href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl bg-emerald-600/80 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                      >
                        💬 WA {info.contact_person_2_name || 'Panitia 2'} (
                        {info.contact_person_2_phone})
                      </a>
                    )}
                  </div>
                </SectionCard>
              )}

              {/* PILAR 4: TEKNIS & HADIAH */}
              {showSection('technical') && (
                <SectionCard
                  number="4"
                  title="Teknis & Hadiah"
                  subtitle="Jadwal Technical Meeting (TM) & Drawing, rincian total hadiah, serta shuttlecock resmi"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <InfoRow
                      label="Jadwal Technical Meeting (TM) & Drawing"
                      value={info.tm_schedule}
                    />
                    <InfoRow label="Lokasi Technical Meeting" value={info.tm_location} />
                  </div>

                  <div className="rounded-xl bg-slate-900/60 border border-slate-700/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                        🏆 Total & Rincian Hadiah
                      </p>
                      {info.total_prize_pool && (
                        <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-bold text-amber-800 dark:text-amber-300">
                          {info.total_prize_pool}
                        </span>
                      )}
                    </div>

                    {(info.prize_champion_1 ||
                      info.prize_champion_2 ||
                      info.prize_champion_3) && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="rounded-xl bg-slate-800 border border-amber-500/30 p-3.5 text-center">
                          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                            🥇 Juara 1
                          </p>
                          <p className="text-sm font-bold text-white mt-1">
                            {info.prize_champion_1 || '-'}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-800 border border-slate-600 p-3.5 text-center">
                          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            🥈 Juara 2
                          </p>
                          <p className="text-sm font-bold text-white mt-1">
                            {info.prize_champion_2 || '-'}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-800 border border-orange-500/30 p-3.5 text-center">
                          <p className="text-xs font-semibold text-orange-700 dark:text-orange-300">
                            🥉 Juara 3 Bersama
                          </p>
                          <p className="text-sm font-bold text-white mt-1">
                            {info.prize_champion_3 || '-'}
                          </p>
                        </div>
                      </div>
                    )}

                    {info.prize_extras && (
                      <p className="text-xs text-slate-300 whitespace-pre-line">
                        🎁 {info.prize_extras}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-900/60 border border-slate-700/80 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <InfoRow label="🏸 Merek Shuttlecock Resmi" value={info.shuttlecock_brand} />
                    <InfoRow
                      label="Ketentuan Biaya Shuttlecock"
                      value={SHUTTLECOCK_POLICY_LABEL[info.shuttlecock_policy]}
                    />
                    {info.shuttlecock_note && (
                      <div className="md:col-span-2">
                        <InfoRow label="Catatan Shuttlecock" value={info.shuttlecock_note} />
                      </div>
                    )}
                  </div>
                </SectionCard>
              )}

              {/* PILAR 5: INFORMASI TAMBAHAN (UNTUK PENONTON & UMUM) */}
              {showSection('spectators') && (
                <SectionCard
                  number="5"
                  title="Informasi Tambahan (Penonton & Umum)"
                  subtitle="Harga tiket masuk (HTM), fasilitas venue, hiburan, dan siaran live streaming"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Harga Tiket Masuk (HTM)
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                            info.htm_type === 'free'
                              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {info.htm_type === 'free' ? 'GRATIS' : 'BERBAYAR'}
                        </span>
                        <span className="text-sm font-semibold text-white">
                          {info.htm_price_note ||
                            (info.htm_type === 'free' ? 'Gratis untuk umum' : '-')}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Siaran Langsung (Live Streaming)
                      </p>
                      {liveStreamHref ? (
                        <a
                          href={liveStreamHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg bg-red-600/15 border border-red-500/30 px-3.5 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/25 transition"
                        >
                          📺 Tonton di {info.live_stream_platform || 'Live Streaming'} →
                        </a>
                      ) : (
                        <p className="text-sm text-white">
                          {info.live_stream_platform || (
                            <span className="text-slate-500 italic">
                              Tersedia Live Score Realtime di aplikasi ini
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  {info.facilities.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Fasilitas & Hiburan Tersedia
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {info.facilities.map((fac) => (
                          <span
                            key={fac}
                            className="rounded-full bg-indigo-500/15 border border-indigo-500/30 px-3 py-1 text-xs font-semibold text-indigo-300"
                          >
                            ✓ {fac}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {info.facilities_note && (
                    <InfoRow
                      label="Keterangan Fasilitas & Hiburan"
                      value={info.facilities_note}
                      multiline
                    />
                  )}
                </SectionCard>
              )}
            </div>
          )}

        {/* TAB PESERTA SAH TERVERIFIKASI */}
        {activeTab === 'participants' && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-3 items-center justify-between print:hidden">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    selectedCategoryId === 'all'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}
                >
                  Semua Kategori ({participants.length})
                </button>
                {categories.map((c) => {
                  const count = participants.filter((p) => p.category_id === c.id).length
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(c.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        selectedCategoryId === c.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      {c.name} ({count})
                    </button>
                  )
                })}
              </div>

              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atlet atau PB..."
                className="rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none min-w-[220px]"
              />
            </div>

            {categories.length === 0 ? (
              <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
                Belum ada kategori yang dibuka pada turnamen ini.
              </div>
            ) : visibleParticipants.length === 0 ? (
              <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
                Belum ada peserta sah (terverifikasi) pada pilihan ini.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleParticipants.map((p) => {
                  const cat = categories.find((c) => c.id === p.category_id)
                  const isDouble = p.category_type === 'double'
                  const isTeam = p.category_type === 'team'

                  return (
                    <div
                      key={p.id}
                      className="bg-slate-800 p-5 rounded-xl border border-slate-700 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-indigo-300 font-semibold truncate">
                          {p.category_name}
                        </span>
                        <span className="shrink-0 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 px-2 py-0.5 font-medium">
                          ✓ Sah
                        </span>
                      </div>

                      {isTeam ? (
                        <div className="flex items-center gap-3">
                          <Avatar name={p.team_name} photoUrl={null} />
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-white truncate">
                              {p.team_name || 'Regu'}
                            </h3>
                            <p className="text-xs text-slate-400 truncate">
                              PB: {p.club_name || '-'}
                            </p>
                          </div>
                        </div>
                      ) : isDouble ? (
                        <div className="flex items-center gap-3">
                          <div className="flex -space-x-2 shrink-0">
                            <Avatar name={p.player_1_name} photoUrl={p.player_1_photo} />
                            <Avatar name={p.player_2_name} photoUrl={p.player_2_photo} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-white truncate">
                              {p.player_1_name} & {p.player_2_name}
                            </h3>
                            <p className="text-xs text-slate-400 truncate">
                              PB: {p.club_name || p.player_1_club || '-'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <Avatar name={p.player_1_name} photoUrl={p.player_1_photo} />
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-white truncate">
                              {p.player_1_name}
                            </h3>
                            <p className="text-xs text-slate-400 truncate">
                              PB: {p.club_name || p.player_1_club || '-'}
                            </p>
                          </div>
                        </div>
                      )}

                      {cat && (
                        <p className="text-[11px] text-slate-500">
                          {CATEGORY_TYPE_LABEL[cat.type]} • {TOURNAMENT_FORMAT_LABEL[cat.format]}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB BAGAN (DRAW) PUBLIK — Hanya tampil jika is_draw_published === true */}
        {activeTab === 'draw' && tournament.is_draw_published && (
          <div className="space-y-5">
            <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => {
                  const mCount = (allCategoryMatchesByCatId.get(c.id) ?? []).filter(
                    (m) => !m.is_bye
                  ).length
                  const active = (activeDrawCategory?.id ?? '') === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setDrawCategoryId(c.id)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-900/70 text-slate-300 border border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      {c.name} ({mCount} laga)
                    </button>
                  )
                })}
              </div>

              {activeDrawCategory && drawCategoryMatches.length > 0 && (
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handlePublicDownloadDrawPdf()}
                  className="rounded-lg bg-slate-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-600 transition disabled:opacity-50 print:hidden"
                >
                  {exportingPdf ? 'Menyiapkan...' : '📄 Unduh Bagan (PDF)'}
                </button>
              )}
            </div>

            {!activeDrawCategory || drawCategoryMatches.length === 0 ? (
              <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
                Bagan pertandingan untuk kategori ini belum dibuat oleh panitia.
              </div>
            ) : (
              <BracketAndScheduleView
                category={activeDrawCategory}
                groups={drawCategoryGroups}
                groupMembers={drawCategoryGroupMembers}
                matches={drawCategoryMatches}
                registrationsById={safeRegsById}
                athletesById={safeAthletesById}
              />
            )}
          </div>
        )}

        {/* TAB JADWAL PERTANDINGAN PUBLIK (PER HARI + FILTER) — Hanya jika is_schedule_published === true */}
        {activeTab === 'schedule' && tournament.is_schedule_published && (
          <div className="space-y-5">
            {scheduleDays.length === 0 ? (
              <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
                Belum ada pertandingan yang dijadwalkan (diatur jam & lapangannya) oleh panitia.
              </div>
            ) : (
              <>
                {/* Tab Pemilih Hari agar Penonton & Atlet Tidak Keliru Hari */}
                <div className="bg-slate-800 p-4 rounded-2xl border border-slate-700 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex overflow-x-auto gap-2 pb-1">
                      {scheduleDays.map((day) => {
                        const active = effectiveScheduleDay === day.dateKey
                        return (
                          <button
                            key={day.dateKey}
                            type="button"
                            onClick={() => setSelectedScheduleDay(day.dateKey)}
                            className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition border ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                                : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:bg-slate-700'
                            }`}
                          >
                            Hari {day.dayNumber} • {formatDayTabLabel(day.dateKey)} ({day.count})
                          </button>
                        )
                      })}
                      {scheduleDays.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSelectedScheduleDay('all')}
                          className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition border ${
                            effectiveScheduleDay === 'all'
                              ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                              : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:bg-slate-700'
                          }`}
                        >
                          Semua Hari ({scheduledNonByeMatches.length})
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={() => void handlePublicDownloadSchedulePdf()}
                      className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition disabled:opacity-50 print:hidden"
                    >
                      {exportingPdf ? 'Menyiapkan...' : '📅 Unduh Jadwal (PDF)'}
                    </button>
                  </div>

                  {/* Bar Filter Kategori, Lapangan & Pencarian Atlet/PB */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-slate-700/70">
                    <select
                      value={scheduleCatFilter}
                      onChange={(e) => setScheduleCatFilter(e.target.value)}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                    >
                      <option value="all">Semua Kategori</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={scheduleCourtFilter}
                      onChange={(e) => setScheduleCourtFilter(e.target.value)}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                    >
                      <option value="all">Semua Lapangan</option>
                      {scheduleCourts.map((court) => (
                        <option key={court} value={court}>
                          🏸 {court}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={scheduleSearch}
                      onChange={(e) => setScheduleSearch(e.target.value)}
                      placeholder="Cari nama atlet, PB, atau #match..."
                      className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                {/* Daftar Jadwal Dikelompokkan per Hari & Blok Jam */}
                {groupedScheduleByDayAndTime.length === 0 ? (
                  <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
                    Tidak ada pertandingan yang cocok dengan filter hari/kategori/lapangan ini.
                  </div>
                ) : (
                  <div className="space-y-6">
                    {groupedScheduleByDayAndTime.map((dayGroup) => (
                      <div key={dayGroup.dateKey} className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                          <h3 className="text-sm sm:text-base font-bold text-white">
                            📆 {formatDayFullHeader(dayGroup.dateKey)}
                          </h3>
                          <span className="text-xs text-slate-400">
                            {dayGroup.slots.reduce((acc, [, list]) => acc + list.length, 0)} laga
                          </span>
                        </div>

                        {dayGroup.slots.map(([clock, slotMatches]) => (
                          <div key={clock} className="space-y-2.5">
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-mono font-bold text-white">
                                🕒 {clock}
                              </span>
                              <span className="text-xs text-slate-400">
                                {slotMatches.length} pertandingan
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                              {slotMatches.map((m) => {
                                const cat = categoriesById.get(m.category_id)
                                const s1 = participantLabel(m.player_1_reg_id)
                                const s2 = participantLabel(m.player_2_reg_id)
                                const totalRounds = totalRoundsByCatId.get(m.category_id) ?? 1
                                const rCode = shortRoundCode(
                                  m.round_number,
                                  totalRounds,
                                  m.stage,
                                  m.round
                                )
                                const p1Won = Boolean(
                                  m.winner_reg_id && m.winner_reg_id === m.player_1_reg_id
                                )
                                const p2Won = Boolean(
                                  m.winner_reg_id && m.winner_reg_id === m.player_2_reg_id
                                )

                                return (
                                  <div
                                    key={m.id}
                                    className={`bg-slate-800 rounded-xl border p-4 space-y-3 ${
                                      m.status === 'ongoing'
                                        ? 'border-amber-500/50 shadow-md'
                                        : 'border-slate-700'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                        <span className="rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 font-bold text-indigo-300 shrink-0">
                                          🏸 {m.court_name || 'Lapangan'}
                                        </span>
                                        <span className="font-semibold text-slate-300 truncate">
                                          {cat?.name ?? '-'} • {rCode} #{m.match_number}
                                        </span>
                                      </div>

                                      <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${
                                          m.status === 'ongoing'
                                            ? 'bg-red-600 text-white animate-pulse'
                                            : m.status === 'finished'
                                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                              : 'bg-slate-700 text-slate-200'
                                        }`}
                                      >
                                        {m.status === 'ongoing'
                                          ? '● LIVE'
                                          : m.status === 'finished'
                                            ? 'Selesai'
                                            : 'Terjadwal'}
                                      </span>
                                    </div>

                                    <div className="space-y-1.5">
                                      {[
                                        { side: s1, won: p1Won },
                                        { side: s2, won: p2Won },
                                      ].map(({ side, won }, idx) => (
                                        <div
                                          key={idx}
                                          className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 border ${
                                            won
                                              ? 'bg-emerald-500/10 border-emerald-500/30'
                                              : 'bg-slate-900/60 border-slate-700/70'
                                          }`}
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <div className="flex -space-x-1.5 shrink-0">
                                              <Avatar
                                                size="sm"
                                                name={side.p1Name ?? side.name}
                                                photoUrl={side.p1Photo}
                                              />
                                              {side.p2Name && (
                                                <Avatar
                                                  size="sm"
                                                  name={side.p2Name}
                                                  photoUrl={side.p2Photo}
                                                />
                                              )}
                                            </div>
                                            <div className="min-w-0">
                                              <p
                                                className={`text-xs font-bold truncate ${
                                                  won
                                                    ? 'text-emerald-700 dark:text-emerald-300'
                                                    : 'text-white'
                                                }`}
                                              >
                                                {side.name}
                                              </p>
                                              {side.club && (
                                                <p className="text-[10px] text-slate-400 truncate">
                                                  {side.club}
                                                </p>
                                              )}
                                            </div>
                                          </div>
                                          {won && (
                                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                                              MENANG
                                            </span>
                                          )}
                                        </div>
                                      ))}
                                    </div>

                                    {m.score && m.score !== 'BYE' && (
                                      <p className="text-xs font-bold text-indigo-300 pt-0.5">
                                        Skor: {m.score}
                                      </p>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Lightbox Perbesar Poster / QRIS */}
        {lightboxImage && (
          <div
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-3xl w-full bg-slate-900 rounded-2xl border border-slate-700 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-white!">{lightboxImage.title}</p>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="rounded-lg bg-slate-700 px-3 py-1 text-xs font-semibold text-white!"
                >
                  Tutup ✕
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title}
                className="w-full max-h-[78vh] object-contain rounded-xl bg-white/5"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
