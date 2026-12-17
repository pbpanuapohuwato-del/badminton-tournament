'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { MatchStatus, Tables, TablesInsert } from '@/utils/database.types'
import {
  buildBwfKnockoutMatches,
  buildGroupStagePlan,
  buildKnockoutMatches,
  computeGroupStandings,
  parseDrawSettings,
  parseScoreDetail,
  selectAdvancingCrossSeeded,
  shuffleArray,
  validateAndComputeBadmintonScore,
  type SetScore,
} from '@/utils/bracketEngine'
import {
  CATEGORY_TYPE_LABEL,
  TOURNAMENT_FORMAT_LABEL,
  registrationDisplayName,
} from '@/utils/tournamentHelpers'
import BracketAndScheduleView from '@/components/BracketAndScheduleView'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'
import DrawWizardModal, { type DrawWizardResult } from '@/components/DrawWizardModal'
import ManageTvCodesModal from '@/components/ManageTvCodesModal'
import AutoScheduleModal from '@/components/AutoScheduleModal'
import { exportDrawToPdf, exportScheduleToPdf } from '@/utils/pdfExport'
import {
  DEFAULT_SCHEDULE_POLICY,
  detectScheduleConflicts,
  findNearestSafeTimeIso,
  type PlannedScheduleAssignment,
  type ScheduleContext,
  type SchedulePolicy,
} from '@/utils/scheduleEngine'

async function fetchMatchesBundle(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  isSuperAdmin: boolean
) {
  const [
    tourRaw,
    taRes,
    catRes,
    regRes,
    athRes,
    tmRes,
    grpRes,
    gmRes,
    matchRes,
    refRes,
    settingsRes,
    tvDisplaysRes,
  ] = await Promise.all([
    supabase.from('tournaments').select('*').order('start_date', { ascending: true }),
    isSuperAdmin
      ? Promise.resolve({ data: [] as Tables<'tournament_admins'>[], error: null })
      : supabase.from('tournament_admins').select('*').eq('user_id', userId),
    supabase.from('categories').select('*').order('name', { ascending: true }),
    supabase.from('registrations').select('*').eq('status', 'verified'),
    supabase.from('athletes').select('*').order('full_name', { ascending: true }),
    supabase.from('team_members').select('*'),
    supabase.from('groups').select('*').order('group_order', { ascending: true }),
    supabase.from('group_members').select('*'),
    supabase
      .from('matches')
      .select('*')
      .order('round_number', { ascending: true })
      .order('match_number', { ascending: true }),
    supabase
      .from('profiles')
      .select('*')
      .contains('roles', ['referee'])
      .order('full_name', { ascending: true }),
    supabase.from('app_settings').select('app_title, logo_url').eq('id', 1).maybeSingle(),
    supabase
      .from('tv_court_displays')
      .select('*')
      .order('venue_name', { ascending: true })
      .order('court_name', { ascending: true }),
  ])

  const assignedIds = new Set((taRes.data ?? []).map((a) => a.tournament_id))
  const filteredTours = (tourRaw.data ?? []).filter(
    (t) => isSuperAdmin || t.created_by === userId || assignedIds.has(t.id)
  )

  return {
    tourRes: { data: filteredTours, error: tourRaw.error ?? taRes.error },
    catRes,
    regRes,
    athRes,
    tmRes,
    grpRes,
    gmRes,
    matchRes,
    refRes,
    settingsRes,
    tvDisplaysRes,
  }
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const offset = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - offset).toISOString().slice(0, 16)
}

export default function ManageMatchesClient({
  backHref,
  userId,
  isSuperAdmin,
}: {
  backHref: string
  userId: string
  isSuperAdmin: boolean
}) {
  const [tournaments, setTournaments] = useState<Tables<'tournaments'>[]>([])
  const [categories, setCategories] = useState<Tables<'categories'>[]>([])
  const [registrations, setRegistrations] = useState<Tables<'registrations'>[]>([])
  const [athletes, setAthletes] = useState<Tables<'athletes'>[]>([])
  const [teamMembers, setTeamMembers] = useState<Tables<'team_members'>[]>([])
  const [groups, setGroups] = useState<Tables<'groups'>[]>([])
  const [groupMembers, setGroupMembers] = useState<Tables<'group_members'>[]>([])
  const [matches, setMatches] = useState<Tables<'matches'>[]>([])
  const [referees, setReferees] = useState<Tables<'profiles'>[]>([])
  const [tvDisplays, setTvDisplays] = useState<Tables<'tv_court_displays'>[]>([])
  const [showTvCodesModal, setShowTvCodesModal] = useState(false)
  const [showAutoScheduleModal, setShowAutoScheduleModal] = useState(false)
  const [schedulePolicy, setSchedulePolicy] = useState<SchedulePolicy>(DEFAULT_SCHEDULE_POLICY)
  const [overrideConflict, setOverrideConflict] = useState(false)
  const [appSettings, setAppSettings] = useState<{ app_title: string; logo_url: string | null }>({
    app_title: 'BADMINTON PLANNER - PBSI POHUWATO',
    logo_url: null,
  })

  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [showDrawWizard, setShowDrawWizard] = useState(false)
  const [showSchedulePdfModal, setShowSchedulePdfModal] = useState(false)
  const [schedulePdfScope, setSchedulePdfScope] = useState<'tournament' | 'category'>('tournament')
  const [schedulePdfDate, setSchedulePdfDate] = useState('')
  const [schedulePdfIncludeUnscheduled, setSchedulePdfIncludeUnscheduled] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)

  // Modal Jadwal
  const [scheduleMatch, setScheduleMatch] = useState<Tables<'matches'> | null>(null)
  const [courtName, setCourtName] = useState('')
  const [scheduledTime, setScheduledTime] = useState('')
  const [matchStatus, setMatchStatus] = useState<MatchStatus>('scheduled')
  const [refereeId, setRefereeId] = useState('')

  // Modal Input Skor (Tunggal / Ganda)
  const [scoreMatch, setScoreMatch] = useState<Tables<'matches'> | null>(null)
  const [sets, setSets] = useState<SetScore[]>([
    { p1: 0, p2: 0 },
    { p1: 0, p2: 0 },
    { p1: 0, p2: 0 },
  ])

  // Modal Kelola Beregu
  const [tieMatch, setTieMatch] = useState<Tables<'matches'> | null>(null)
  const [submatches, setSubmatches] = useState<Tables<'tie_submatches'>[]>([])
  const [activeSubId, setActiveSubId] = useState<string | null>(null)
  const [subSets, setSubSets] = useState<SetScore[]>([
    { p1: 0, p2: 0 },
    { p1: 0, p2: 0 },
    { p1: 0, p2: 0 },
  ])

  const router = useRouter()
  const supabase = createClient()

  const applyBundle = useCallback(
    (res: Awaited<ReturnType<typeof fetchMatchesBundle>>) => {
      const tours = res.tourRes.data ?? []
      const allowedTourIds = new Set(tours.map((t) => t.id))
      const cats = (res.catRes.data ?? []).filter(
        (c) => isSuperAdmin || allowedTourIds.has(c.tournament_id)
      )

      setTournaments(tours)
      setCategories(cats)
      setRegistrations(res.regRes.data ?? [])
      setAthletes(res.athRes.data ?? [])
      setTeamMembers(res.tmRes.data ?? [])
      setGroups(res.grpRes.data ?? [])
      setGroupMembers(res.gmRes.data ?? [])
      setMatches(res.matchRes.data ?? [])
      setReferees(res.refRes.data ?? [])
      setTvDisplays(res.tvDisplaysRes.data ?? [])
      if (res.settingsRes.data) {
        setAppSettings(res.settingsRes.data)
      }
      setSelectedCategoryId((prev) => prev || (cats[0]?.id ?? ''))
      setLoading(false)
    },
    [isSuperAdmin]
  )

  useEffect(() => {
    let active = true
    void fetchMatchesBundle(supabase, userId, isSuperAdmin).then((res) => {
      if (active) applyBundle(res)
    })
    return () => {
      active = false
    }
  }, [supabase, userId, isSuperAdmin, applyBundle])

  const refresh = () => {
    void fetchMatchesBundle(supabase, userId, isSuperAdmin).then(applyBundle)
  }

  const athletesById = useMemo(
    () => new Map(athletes.map((a) => [a.id, a])),
    [athletes]
  )
  const registrationsById = useMemo(
    () => new Map(registrations.map((r) => [r.id, r])),
    [registrations]
  )
  const tournamentsById = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t])),
    [tournaments]
  )
  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  )
  const teamMembersByRegId = useMemo(() => {
    const map = new Map<string, Tables<'team_members'>[]>()
    for (const tm of teamMembers) {
      const list = map.get(tm.registration_id) ?? []
      list.push(tm)
      map.set(tm.registration_id, list)
    }
    return map
  }, [teamMembers])
  const refereesById = useMemo(
    () => new Map(referees.map((r) => [r.id, r])),
    [referees]
  )

  const scheduleContext: ScheduleContext = useMemo(
    () => ({
      allMatches: matches,
      categoriesById,
      registrationsById,
      athletesById,
      teamMembersByRegId,
      refereesById,
    }),
    [matches, categoriesById, registrationsById, athletesById, teamMembersByRegId, refereesById]
  )

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId)
  const selectedTournament = selectedCategory
    ? tournamentsById.get(selectedCategory.tournament_id)
    : undefined

  const tournamentTvCourts = useMemo(() => {
    if (!selectedTournament) return []
    const items = tvDisplays.filter((d) => d.tournament_id === selectedTournament.id)
    const uniqueVenues = new Set(items.map((d) => d.venue_name.trim().toLowerCase()))
    const multiVenue = uniqueVenues.size > 1
    return items.map((d) => ({
      id: d.id,
      label: multiVenue ? `${d.venue_name} - ${d.court_name}` : d.court_name,
      venue: d.venue_name,
      court: d.court_name,
    }))
  }, [tvDisplays, selectedTournament])

  const tournamentCategoryIds = useMemo(() => {
    if (!selectedCategory) return new Set<string>()
    return new Set(
      categories
        .filter((c) => c.tournament_id === selectedCategory.tournament_id)
        .map((c) => c.id)
    )
  }, [categories, selectedCategory])

  const allCategoryMatchesByCatId = useMemo(() => {
    const map = new Map<string, Tables<'matches'>[]>()
    for (const m of matches) {
      const list = map.get(m.category_id) ?? []
      list.push(m)
      map.set(m.category_id, list)
    }
    return map
  }, [matches])

  const availableScheduleDates = useMemo(() => {
    const targetMatches = matches.filter((m) => {
      if (m.is_bye || !m.scheduled_time) return false
      if (schedulePdfScope === 'category') return m.category_id === selectedCategoryId
      return tournamentCategoryIds.has(m.category_id)
    })
    const keys = new Set<string>()
    for (const m of targetMatches) {
      if (!m.scheduled_time) continue
      const d = new Date(m.scheduled_time)
      if (Number.isNaN(d.getTime())) continue
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`
      keys.add(key)
    }
    return Array.from(keys).sort()
  }, [matches, schedulePdfScope, selectedCategoryId, tournamentCategoryIds])

  const categoryParticipants = useMemo(
    () => registrations.filter((r) => r.category_id === selectedCategoryId),
    [registrations, selectedCategoryId]
  )

  const categoryGroups = useMemo(
    () => groups.filter((g) => g.category_id === selectedCategoryId),
    [groups, selectedCategoryId]
  )

  const categoryGroupMembers = useMemo(() => {
    const gIds = new Set(categoryGroups.map((g) => g.id))
    return groupMembers.filter((gm) => gIds.has(gm.group_id))
  }, [categoryGroups, groupMembers])

  const categoryMatches = useMemo(
    () => matches.filter((m) => m.category_id === selectedCategoryId),
    [matches, selectedCategoryId]
  )

  const advanceWinnerToNextMatch = async (
    match: Tables<'matches'>,
    winnerRegId: string
  ) => {
    if (!match.next_match_id || !match.next_slot) return
    const patch =
      match.next_slot === 1
        ? { player_1_reg_id: winnerRegId }
        : { player_2_reg_id: winnerRegId }

    const { error } = await supabase
      .from('matches')
      .update(patch)
      .eq('id', match.next_match_id)

    if (error) {
      throw new Error(`Gagal memajukan pemenang ke babak berikut: ${error.message}`)
    }
  }

  const executeDrawWizard = async (wizard: DrawWizardResult) => {
    if (!selectedCategory) return
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      // 1. Simpan metadata Draw Wizard & format ke categories
      const { error: catErr } = await supabase
        .from('categories')
        .update({
          format: wizard.format,
          group_size: wizard.groupSize,
          advance_per_group: wizard.advancePerGroup,
          draw_settings: wizard.drawSettings,
        })
        .eq('id', selectedCategory.id)
      if (catErr) throw new Error(`Gagal menyimpan pengaturan draw: ${catErr.message}`)

      // 2. Simpan seed pada registrations (reset seed lama kategori ini, lalu pasang seed baru)
      const { error: clearSeedErr } = await supabase
        .from('registrations')
        .update({ seed: null })
        .eq('category_id', selectedCategory.id)
      if (clearSeedErr) throw new Error(`Gagal mereset unggulan: ${clearSeedErr.message}`)

      const seedPairs = Object.entries(wizard.seedAssignments)
      for (const [regId, seedNum] of seedPairs) {
        const { error: sErr } = await supabase
          .from('registrations')
          .update({ seed: seedNum })
          .eq('id', regId)
        if (sErr) throw new Error(`Gagal menyimpan unggulan #${seedNum}: ${sErr.message}`)
      }

      // 3. Hapus bagan & grup lama kategori ini
      const { error: delMErr } = await supabase
        .from('matches')
        .delete()
        .eq('category_id', selectedCategory.id)
      if (delMErr) throw new Error(delMErr.message)

      const { error: delGErr } = await supabase
        .from('groups')
        .delete()
        .eq('category_id', selectedCategory.id)
      if (delGErr) throw new Error(delGErr.message)

      // 4. Generate bagan sesuai pilihan Draw Wizard
      const resolveClubKey = (r: Tables<'registrations'>) => {
        if (r.club_name?.trim()) return r.club_name.trim()
        const a1 = r.athlete_1_id ? athletesById.get(r.athlete_1_id) : undefined
        if (a1?.club_name?.trim()) return a1.club_name.trim()
        const a2 = r.athlete_2_id ? athletesById.get(r.athlete_2_id) : undefined
        return a2?.club_name?.trim() ?? null
      }

      if (wizard.format === 'knockout') {
        const entries = categoryParticipants.map((r) => ({
          registrationId: r.id,
          seed: wizard.seedAssignments[r.id] ?? null,
          clubKey: resolveClubKey(r),
        }))
        const matchRows = buildBwfKnockoutMatches(selectedCategory.id, entries, {
          drawSize: wizard.drawSize,
          shuffleUnseeded: wizard.shuffleUnseeded,
          separateClubs: wizard.separateClubs,
        })
        const { error } = await supabase.from('matches').insert(matchRows)
        if (error) throw new Error(error.message)
      } else {
        const seededIds = Object.entries(wizard.seedAssignments)
          .sort((a, b) => a[1] - b[1])
          .map(([id]) => id)
        const seededSet = new Set(seededIds)
        const restIds = categoryParticipants
          .filter((r) => !seededSet.has(r.id))
          .map((r) => r.id)
        const orderedIds = [
          ...seededIds,
          ...(wizard.shuffleUnseeded ? shuffleArray(restIds) : restIds),
        ]

        const plan = buildGroupStagePlan(selectedCategory.id, orderedIds, wizard.groupSize)
        const { error: gErr } = await supabase.from('groups').insert(plan.groups)
        if (gErr) throw new Error(gErr.message)
        const { error: gmErr } = await supabase.from('group_members').insert(plan.members)
        if (gmErr) throw new Error(gmErr.message)
        const { error: mErr } = await supabase.from('matches').insert(plan.matches)
        if (mErr) throw new Error(mErr.message)
      }

      setShowDrawWizard(false)
      setSuccessMsg('Drawing selesai! Bagan pertandingan standar BWF berhasil dibuat.')
      refresh()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat drawing pertandingan.')
    } finally {
      setBusy(false)
    }
  }

  const handleOpenDrawWizard = () => {
    if (!selectedCategory) return
    if (categoryParticipants.length < 2) {
      setErrorMsg('Minimal dibutuhkan 2 Peserta Sah (Terverifikasi) untuk membuat drawing.')
      return
    }
    setErrorMsg('')
    setSuccessMsg('')
    setShowDrawWizard(true)
  }

  const handleExportDrawPdf = async () => {
    if (!selectedCategory || categoryMatches.length === 0) return
    setExportingPdf(true)
    setErrorMsg('')
    try {
      await exportDrawToPdf({
        tournament: selectedTournament,
        category: selectedCategory,
        groups: categoryGroups,
        groupMembers: categoryGroupMembers,
        matches: categoryMatches,
        registrationsById,
        athletesById,
        logoUrl: appSettings.logo_url,
        appTitle: appSettings.app_title,
      })
      setSuccessMsg('File PDF Draw (Bagan) berhasil diunduh!')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengekspor PDF Draw.')
    } finally {
      setExportingPdf(false)
    }
  }

  const handleExportSchedulePdf = async () => {
    if (!selectedCategory) return
    setExportingPdf(true)
    setErrorMsg('')
    try {
      const targetMatches = matches.filter((m) =>
        schedulePdfScope === 'category'
          ? m.category_id === selectedCategory.id
          : tournamentCategoryIds.has(m.category_id)
      )
      const parsedDrawSettings = parseDrawSettings(
        selectedCategory.draw_settings,
        selectedCategory.name,
        selectedTournament?.location ?? ''
      )
      const res = await exportScheduleToPdf({
        tournament: selectedTournament,
        categoriesById,
        matches: targetMatches,
        allCategoryMatchesByCatId,
        registrationsById,
        athletesById,
        filterDateKey: schedulePdfDate,
        includeUnscheduled: schedulePdfIncludeUnscheduled,
        logoUrl: appSettings.logo_url,
        appTitle: appSettings.app_title,
        website: parsedDrawSettings.website,
      })
      if (res.exportedCount === 0) {
        setErrorMsg(
          'Belum ada pertandingan terjadwal sesuai filter yang dipilih. Atur waktu pertandingan terlebih dahulu atau centang opsi sertakan laga tanpa jam.'
        )
      } else {
        setShowSchedulePdfModal(false)
        setSuccessMsg(`File PDF Jadwal Pertandingan (${res.exportedCount} laga) berhasil diunduh!`)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengekspor PDF Jadwal.')
    } finally {
      setExportingPdf(false)
    }
  }

  const executeAdvanceGroupsToKnockout = async () => {
    if (!selectedCategory) return
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      const groupMatches = categoryMatches.filter((m) => m.stage === 'group')
      const orderedGroups = categoryGroups.map((g) => {
        const memberIds = categoryGroupMembers
          .filter((gm) => gm.group_id === g.id)
          .map((gm) => gm.registration_id)
        const matchesInGroup = groupMatches.filter((m) => m.group_id === g.id)
        return {
          groupId: g.id,
          standings: computeGroupStandings(memberIds, matchesInGroup),
        }
      })

      const qualifiers = selectAdvancingCrossSeeded(
        orderedGroups,
        selectedCategory.advance_per_group
      )
      if (qualifiers.length < 2) {
        throw new Error('Minimal 2 peserta lolos grup untuk membuat babak gugur.')
      }

      const knockoutRows = buildKnockoutMatches(selectedCategory.id, qualifiers)
      const { error } = await supabase.from('matches').insert(knockoutRows)
      if (error) throw new Error(error.message)

      setSuccessMsg('Bagan Babak Gugur dari hasil fase grup berhasil dibuat!')
      refresh()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat babak gugur.')
    } finally {
      setBusy(false)
    }
  }

  const handleAdvanceGroupsToKnockout = () => {
    if (!selectedCategory) return
    const groupMatches = categoryMatches.filter((m) => m.stage === 'group')
    const unfinished = groupMatches.filter((m) => m.status !== 'finished').length
    if (unfinished > 0) {
      setConfirmDialog({
        title: 'Lanjutkan ke Bagan Gugur?',
        message: `Masih ada ${unfinished} laga grup yang belum selesai. Tetap lanjut buat bagan gugur sekarang?`,
        confirmLabel: 'Ya, Lanjutkan',
        variant: 'warning',
        onConfirm: executeAdvanceGroupsToKnockout,
      })
      return
    }
    void executeAdvanceGroupsToKnockout()
  }

  const manualScheduleConflicts = useMemo(() => {
    if (!scheduleMatch || !scheduledTime) return []
    const iso = new Date(scheduledTime).toISOString()
    return detectScheduleConflicts(
      scheduleMatch,
      iso,
      courtName.trim() || null,
      refereeId || null,
      schedulePolicy,
      scheduleContext
    )
  }, [scheduleMatch, scheduledTime, courtName, refereeId, schedulePolicy, scheduleContext])

  const hasHardScheduleConflict = manualScheduleConflicts.some((c) => c.severity === 'error')

  const openScheduleModal = (m: Tables<'matches'>) => {
    setScheduleMatch(m)
    setCourtName(m.court_name ?? '')
    setScheduledTime(toLocalInputValue(m.scheduled_time))
    setMatchStatus((m.status ?? 'scheduled') as MatchStatus)
    setRefereeId(m.referee_id ?? '')
    setOverrideConflict(false)
    setErrorMsg('')
  }

  const handleFindNearestSafeSlot = () => {
    if (!scheduleMatch) return
    const baseIso = scheduledTime
      ? new Date(scheduledTime).toISOString()
      : selectedTournament?.start_date
        ? new Date(`${selectedTournament.start_date}T09:00:00`).toISOString()
        : new Date().toISOString()
    const targetCourt = courtName.trim() || tournamentTvCourts[0]?.label || 'Lapangan 1'
    if (!courtName.trim()) setCourtName(targetCourt)

    const safeIso = findNearestSafeTimeIso(
      scheduleMatch,
      baseIso,
      targetCourt,
      refereeId || null,
      schedulePolicy,
      scheduleContext
    )
    if (!safeIso) {
      setErrorMsg('Tidak ditemukan slot aman dalam 12 jam ke depan pada lapangan ini.')
      return
    }
    setScheduledTime(toLocalInputValue(safeIso))
    setOverrideConflict(false)
    setErrorMsg('')
  }

  const handleTogglePublicShare = async (field: 'is_draw_published' | 'is_schedule_published') => {
    if (!selectedTournament) return
    const nextValue = !selectedTournament[field]
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    const patch =
      field === 'is_draw_published'
        ? { is_draw_published: nextValue }
        : { is_schedule_published: nextValue }

    const { error } = await supabase
      .from('tournaments')
      .update(patch)
      .eq('id', selectedTournament.id)

    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal mengubah status publikasi: ${error.message}`)
      return
    }

    const label = field === 'is_draw_published' ? 'Bagan (Draw)' : 'Jadwal Pertandingan'
    setSuccessMsg(
      nextValue
        ? `${label} untuk "${selectedTournament.title}" kini ditayangkan di Halaman Publik!`
        : `${label} untuk "${selectedTournament.title}" disembunyikan dari Halaman Publik.`
    )
    refresh()
  }

  const handleApplyAutoSchedule = async (
    assignments: PlannedScheduleAssignment[],
    usedPolicy: SchedulePolicy
  ) => {
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')
    setSchedulePolicy(usedPolicy)

    try {
      let updated = 0
      for (const item of assignments) {
        const { error } = await supabase
          .from('matches')
          .update({
            court_name: item.courtName,
            scheduled_time: item.scheduledTimeIso,
          })
          .eq('id', item.matchId)
        if (error) throw new Error(error.message)
        updated++
      }
      setShowAutoScheduleModal(false)
      setSuccessMsg(
        `Berhasil menjadwalkan otomatis ${updated} pertandingan (durasi ${usedPolicy.matchDurationMinutes} mnt, jeda atlet min. ${usedPolicy.athleteRestMinutes} mnt).`
      )
      refresh()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? `Gagal menyimpan jadwal massal: ${err.message}` : 'Gagal menyimpan jadwal massal.'
      )
    } finally {
      setBusy(false)
    }
  }

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!scheduleMatch) return

    if (hasHardScheduleConflict && !overrideConflict) {
      setErrorMsg(
        'Jadwal memiliki bentrok lapangan atau kurang jeda istirahat atlet. Klik "Cari Slot Aman Terdekat" atau ubah jam/lapangan terlebih dahulu.'
      )
      return
    }

    setBusy(true)
    setErrorMsg('')

    const { error } = await supabase
      .from('matches')
      .update({
        court_name: courtName.trim() || null,
        scheduled_time: scheduledTime ? new Date(scheduledTime).toISOString() : null,
        status: matchStatus,
        referee_id: refereeId || null,
      })
      .eq('id', scheduleMatch.id)

    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal menyimpan jadwal: ${error.message}`)
      return
    }

    setScheduleMatch(null)
    setSuccessMsg('Jadwal pertandingan diperbarui.')
    refresh()
  }

  const openScoreOrTieModal = async (m: Tables<'matches'>) => {
    if (!selectedCategory) return
    setErrorMsg('')
    setSuccessMsg('')

    if (m.referee_id && m.status === 'ongoing') {
      setErrorMsg(
        '🔒 Pertandingan sedang dipimpin langsung oleh Wasit. Super Admin dan Panitia tidak dapat mengintervensi perhitungan poin demi integritas pertandingan.'
      )
      return
    }

    if (selectedCategory.type === 'team') {
      setBusy(true)
      const { data: existingSubs, error: fetchErr } = await supabase
        .from('tie_submatches')
        .select('*')
        .eq('match_id', m.id)
        .order('sub_order', { ascending: true })

      if (fetchErr) {
        setBusy(false)
        setErrorMsg(`Gagal memuat partai beregu: ${fetchErr.message}`)
        return
      }

      let subs = existingSubs ?? []
      if (subs.length === 0) {
        const count = selectedCategory.team_match_count ?? 3
        const rawStructure = Array.isArray(selectedCategory.team_structure)
          ? selectedCategory.team_structure
          : []
        const inserts: TablesInsert<'tie_submatches'>[] = Array.from(
          { length: count },
          (_, idx) => {
            const subType = rawStructure[idx] === 'double' ? 'double' : 'single'
            return {
              match_id: m.id,
              sub_order: idx + 1,
              label: `Partai ${idx + 1} (${subType === 'double' ? 'Ganda' : 'Tunggal'})`,
              match_type: subType,
              status: 'scheduled',
            }
          }
        )
        const { data: createdSubs, error: insErr } = await supabase
          .from('tie_submatches')
          .insert(inserts)
          .select('*')
          .order('sub_order', { ascending: true })

        if (insErr) {
          setBusy(false)
          setErrorMsg(`Gagal membuat sub-partai beregu: ${insErr.message}`)
          return
        }
        subs = createdSubs ?? []
      }

      setBusy(false)
      setTieMatch(m)
      setSubmatches(subs)
      setActiveSubId(null)
      return
    }

    // Tunggal / Ganda
    const existing = parseScoreDetail(m.score_detail)
    setSets([
      existing[0] ?? { p1: 0, p2: 0 },
      existing[1] ?? { p1: 0, p2: 0 },
      existing[2] ?? { p1: 0, p2: 0 },
    ])
    setScoreMatch(m)
  }

  const handleSaveMatchScore = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!scoreMatch) return

    if (scoreMatch.referee_id && scoreMatch.status === 'ongoing') {
      setErrorMsg(
        '🔒 Pertandingan sedang dipimpin langsung oleh Wasit. Skor tidak dapat diintervensi.'
      )
      return
    }

    const evaluated = validateAndComputeBadmintonScore(sets)
    if (!evaluated.valid || !evaluated.winnerSide) {
      setErrorMsg(evaluated.error ?? 'Skor tidak valid.')
      return
    }

    const winnerRegId =
      evaluated.winnerSide === 1 ? scoreMatch.player_1_reg_id : scoreMatch.player_2_reg_id
    if (!winnerRegId) {
      setErrorMsg('Peserta pertandingan belum lengkap.')
      return
    }

    setBusy(true)
    setErrorMsg('')

    try {
      const { error } = await supabase
        .from('matches')
        .update({
          score: evaluated.formatted,
          score_detail: evaluated.detail,
          winner_reg_id: winnerRegId,
          status: 'finished',
        })
        .eq('id', scoreMatch.id)

      if (error) throw new Error(error.message)

      await advanceWinnerToNextMatch(scoreMatch, winnerRegId)

      setScoreMatch(null)
      setSuccessMsg('Skor disimpan dan pemenang otomatis dimajukan.')
      refresh()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan skor.')
    } finally {
      setBusy(false)
    }
  }

  const handleUpdateSubLineup = async (
    subId: string,
    patch: Partial<Tables<'tie_submatches'>>
  ) => {
    const { error } = await supabase.from('tie_submatches').update(patch).eq('id', subId)
    if (error) {
      setErrorMsg(`Gagal memperbarui line-up: ${error.message}`)
      return
    }
    setSubmatches((prev) => prev.map((s) => (s.id === subId ? { ...s, ...patch } : s)))
  }

  const handleSaveSubScore = async (sub: Tables<'tie_submatches'>) => {
    if (!tieMatch) return
    const evaluated = validateAndComputeBadmintonScore(subSets)
    if (!evaluated.valid || !evaluated.winnerSide) {
      setErrorMsg(evaluated.error ?? 'Skor sub-partai tidak valid.')
      return
    }

    setBusy(true)
    setErrorMsg('')

    try {
      const { error } = await supabase
        .from('tie_submatches')
        .update({
          score: evaluated.formatted,
          score_detail: evaluated.detail,
          winner_side: evaluated.winnerSide,
          status: 'finished',
        })
        .eq('id', sub.id)

      if (error) throw new Error(error.message)

      const updatedSubs = submatches.map((s) =>
        s.id === sub.id
          ? {
              ...s,
              score: evaluated.formatted,
              score_detail: evaluated.detail,
              winner_side: evaluated.winnerSide!,
              status: 'finished' as MatchStatus,
            }
          : s
      )
      setSubmatches(updatedSubs)
      setActiveSubId(null)

      // Hitung skor tie beregu
      const wins1 = updatedSubs.filter((s) => s.winner_side === 1).length
      const wins2 = updatedSubs.filter((s) => s.winner_side === 2).length
      const majority = Math.floor(updatedSubs.length / 2) + 1
      const tieScore = `${wins1} - ${wins2}`

      let winnerRegId: string | null = null
      let nextStatus: MatchStatus = 'ongoing'
      if (wins1 >= majority && tieMatch.player_1_reg_id) {
        winnerRegId = tieMatch.player_1_reg_id
        nextStatus = 'finished'
      } else if (wins2 >= majority && tieMatch.player_2_reg_id) {
        winnerRegId = tieMatch.player_2_reg_id
        nextStatus = 'finished'
      }

      const { error: parentErr } = await supabase
        .from('matches')
        .update({
          score: tieScore,
          winner_reg_id: winnerRegId,
          status: nextStatus,
        })
        .eq('id', tieMatch.id)

      if (parentErr) throw new Error(parentErr.message)

      if (winnerRegId) {
        await advanceWinnerToNextMatch(tieMatch, winnerRegId)
        setSuccessMsg(`Pertemuan beregu selesai (${tieScore}) dan pemenang dimajukan!`)
      } else {
        setSuccessMsg(`Skor partai tersimpan. Skor sementara regu: ${tieScore}`)
      }
      refresh()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan skor sub-partai.')
    } finally {
      setBusy(false)
    }
  }

  const regName = (regId: string | null) => {
    if (!regId || !selectedCategory) return 'TBD'
    const reg = registrationsById.get(regId)
    if (!reg) return 'TBD'
    return registrationDisplayName(reg, selectedCategory.type, athletesById)
  }

  const teamRoster = (regId: string | null) => {
    if (!regId) return []
    const ids = new Set(
      teamMembers.filter((tm) => tm.registration_id === regId).map((tm) => tm.athlete_id)
    )
    return athletes.filter((a) => ids.has(a.id))
  }

  const hasGroups = categoryGroups.length > 0
  const hasKnockout = categoryMatches.some((m) => m.stage === 'knockout')

  return (
    <div className="min-h-screen bg-slate-900 text-white p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-8 bg-slate-800 p-6 rounded-xl border border-slate-700">
          <div>
            <button
              onClick={() => router.push(backHref)}
              className="text-xs text-indigo-400 hover:underline mb-1 inline-block"
            >
              ← Kembali ke Dashboard
            </button>
            <h1 className="text-2xl font-bold">Bagan, Jadwal & Skor Pertandingan</h1>
            <p className="text-slate-400 text-sm">
              Generate bagan sistem gugur, pembagian fase grup/pool, atur lapangan, dan input skor.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mb-6 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400 border border-emerald-500/20">
            {successMsg}
          </div>
        )}

        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat data pertandingan...</p>
        ) : categories.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Belum ada kategori pertandingan. Buat turnamen dan kategori terlebih dahulu.
          </div>
        ) : (
          <>
            <div className="bg-slate-800 p-5 rounded-xl border border-slate-700 mb-8 flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5 min-w-[260px] flex-1">
                <label className="block text-xs font-medium text-slate-300">
                  Pilih Kategori Pertandingan
                </label>
                <select
                  value={selectedCategoryId}
                  onChange={(e) => {
                    setSelectedCategoryId(e.target.value)
                    setErrorMsg('')
                    setSuccessMsg('')
                  }}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({CATEGORY_TYPE_LABEL[c.type]} • {TOURNAMENT_FORMAT_LABEL[c.format]}) —{' '}
                      {tournamentsById.get(c.tournament_id)?.title ?? '-'}
                    </option>
                  ))}
                </select>
                {selectedCategory && (
                  <p className="text-xs text-slate-400">
                    Peserta Sah Terverifikasi:{' '}
                    <strong className="text-white">{categoryParticipants.length}</strong>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busy || categoryParticipants.length < 2}
                  onClick={handleOpenDrawWizard}
                  className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                >
                  {categoryMatches.length > 0
                    ? '⚡ Draw Wizard (Ulang)'
                    : '⚡ Buat Drawing (Draw Wizard)'}
                </button>

                {categoryMatches.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShowAutoScheduleModal(true)}
                      className="rounded-lg bg-sky-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 transition disabled:opacity-50"
                    >
                      🗓️ Jadwal Massal Otomatis
                    </button>

                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={() => void handleExportDrawPdf()}
                      className="rounded-lg bg-slate-700 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-slate-600 transition disabled:opacity-50"
                    >
                      {exportingPdf ? 'Menyiapkan...' : '📄 Unduh Draw (PDF)'}
                    </button>

                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={() => {
                        setSchedulePdfDate('')
                        setShowSchedulePdfModal(true)
                      }}
                      className="rounded-lg bg-emerald-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition disabled:opacity-50"
                    >
                      📅 Unduh Jadwal (PDF)
                    </button>
                  </>
                )}

                {selectedTournament && (
                  <button
                    type="button"
                    onClick={() => setShowTvCodesModal(true)}
                    className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-3.5 py-2.5 text-sm font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition"
                  >
                    📺 Kode TV ({tournamentTvCourts.length})
                  </button>
                )}

                {selectedCategory?.format === 'group_knockout' && hasGroups && !hasKnockout && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAdvanceGroupsToKnockout()}
                    className="rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-500 transition disabled:opacity-50"
                  >
                    Lanjutkan ke Bagan Gugur
                  </button>
                )}
              </div>
            </div>

            {/* Panel Share Publik Bagan (Draw) & Jadwal Pertandingan */}
            {selectedTournament && (
              <div className="bg-slate-800 px-5 py-4 rounded-xl border border-slate-700 mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    🌐 Share Publik Turnamen: {selectedTournament.title}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Bagan (Draw) dan Jadwal Pertandingan hanya tampil di halaman publik jika
                    diaktifkan oleh Admin Turnamen atau Super Admin.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTogglePublicShare('is_draw_published')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold border transition disabled:opacity-50 ${
                      selectedTournament.is_draw_published
                        ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                        : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {selectedTournament.is_draw_published
                      ? '✓ Bagan: Tayang Publik'
                      : '🔒 Share Bagan ke Publik'}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTogglePublicShare('is_schedule_published')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold border transition disabled:opacity-50 ${
                      selectedTournament.is_schedule_published
                        ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                        : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {selectedTournament.is_schedule_published
                      ? '✓ Jadwal: Tayang Publik'
                      : '🔒 Share Jadwal ke Publik'}
                  </button>

                  <Link
                    href={`/tournaments/${selectedTournament.id}`}
                    target="_blank"
                    className="rounded-lg bg-indigo-600/15 border border-indigo-500/30 px-3 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/25 transition"
                  >
                    👁️ Lihat Publik ↗
                  </Link>
                </div>
              </div>
            )}

            {categoryMatches.length === 0 ? (
              <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
                Belum ada bagan/jadwal untuk kategori ini. Klik{' '}
                <strong className="text-white">⚡ Buat Drawing (Draw Wizard)</strong> di atas untuk
                memulai proses drawing ala Badminton Tournament Planner.
              </div>
            ) : (
              selectedCategory && (
                <BracketAndScheduleView
                  category={selectedCategory}
                  groups={categoryGroups}
                  groupMembers={categoryGroupMembers}
                  matches={categoryMatches}
                  registrationsById={registrationsById}
                  athletesById={athletesById}
                  onEditSchedule={openScheduleModal}
                  onInputScore={(m) => void openScoreOrTieModal(m)}
                />
              )
            )}
          </>
        )}

        {/* Modal Atur Jadwal dengan Proteksi Bentrok Lapangan & Jeda Istirahat Atlet */}
        {scheduleMatch && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-lg w-full p-6 border border-slate-700 max-h-[92vh] overflow-y-auto">
              <h2 className="text-lg font-bold mb-1">Atur Jadwal & Lapangan</h2>
              <p className="text-xs text-slate-400 mb-4">
                {regName(scheduleMatch.player_1_reg_id)} vs {regName(scheduleMatch.player_2_reg_id)}
              </p>

              {/* Pengaturan Acuan Proteksi Durasi & Jeda Atlet */}
              <div className="mb-4 rounded-xl bg-slate-900/60 border border-slate-700 p-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Durasi / Laga (menit)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={120}
                    value={schedulePolicy.matchDurationMinutes}
                    onChange={(e) =>
                      setSchedulePolicy((p) => ({
                        ...p,
                        matchDurationMinutes: Math.max(10, Number(e.target.value) || 35),
                      }))
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Jeda Istirahat Atlet (menit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={schedulePolicy.athleteRestMinutes}
                    onChange={(e) =>
                      setSchedulePolicy((p) => ({
                        ...p,
                        athleteRestMinutes: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <form onSubmit={handleSaveSchedule} className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nama Lapangan</label>
                  <input
                    type="text"
                    list="tv-court-suggestions"
                    value={courtName}
                    onChange={(e) => {
                      setCourtName(e.target.value)
                      setOverrideConflict(false)
                    }}
                    placeholder="Contoh: Lapangan 1"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                  {tournamentTvCourts.length > 0 && (
                    <>
                      <datalist id="tv-court-suggestions">
                        {tournamentTvCourts.map((c) => (
                          <option key={c.id} value={c.label} />
                        ))}
                      </datalist>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {tournamentTvCourts.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setCourtName(c.label)
                              setOverrideConflict(false)
                            }}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border transition ${
                              courtName.trim().toLowerCase() === c.label.toLowerCase()
                                ? 'bg-indigo-600 text-white border-indigo-500'
                                : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:bg-slate-700'
                            }`}
                          >
                            🏸 {c.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs text-slate-300">Waktu Pertandingan</label>
                    <button
                      type="button"
                      onClick={handleFindNearestSafeSlot}
                      className="text-[11px] font-semibold text-indigo-400 hover:underline"
                    >
                      ✨ Cari Slot Aman Terdekat
                    </button>
                  </div>
                  <input
                    type="datetime-local"
                    value={scheduledTime}
                    onChange={(e) => {
                      setScheduledTime(e.target.value)
                      setOverrideConflict(false)
                    }}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                {/* Panel Deteksi Bentrok Real-Time */}
                {scheduledTime && manualScheduleConflicts.length === 0 && (
                  <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-xs text-emerald-400">
                    ✓ Jadwal aman: bebas bentrok lapangan ({schedulePolicy.matchDurationMinutes}{' '}
                    mnt) & jeda istirahat atlet lintas kategori ({schedulePolicy.athleteRestMinutes}{' '}
                    mnt) tercukupi.
                  </div>
                )}

                {manualScheduleConflicts.length > 0 && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-red-400">
                        ⚠️ Terdeteksi {manualScheduleConflicts.length} Bentrok Jadwal
                      </p>
                      <button
                        type="button"
                        onClick={handleFindNearestSafeSlot}
                        className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                      >
                        ✨ Geser ke Slot Aman
                      </button>
                    </div>
                    <ul className="space-y-1 text-red-300 list-disc pl-4">
                      {manualScheduleConflicts.map((c, idx) => (
                        <li key={idx}>{c.message}</li>
                      ))}
                    </ul>
                    {hasHardScheduleConflict && (
                      <label className="flex items-center gap-2 pt-1.5 border-t border-red-500/20 text-[11px] text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={overrideConflict}
                          onChange={(e) => setOverrideConflict(e.target.checked)}
                        />
                        <span>Tetap simpan paksa (abaikan proteksi bentrok ini)</span>
                      </label>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Status</label>
                  <select
                    value={matchStatus}
                    onChange={(e) => setMatchStatus(e.target.value as MatchStatus)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="scheduled">Terjadwal</option>
                    <option value="ongoing">Sedang Berlangsung</option>
                    <option value="finished">Selesai</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Wasit yang Bertugas</label>
                  <select
                    value={refereeId}
                    onChange={(e) => setRefereeId(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="">-- Belum Ditetapkan --</option>
                    {referees.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setScheduleMatch(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy || (hasHardScheduleConflict && !overrideConflict)}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    Simpan Jadwal
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Input Skor Tunggal / Ganda */}
        {scoreMatch && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-md w-full p-6 border border-slate-700">
              <h2 className="text-lg font-bold mb-1">Input Skor Pertandingan</h2>
              <p className="text-xs text-indigo-300 mb-4">
                {regName(scoreMatch.player_1_reg_id)} vs {regName(scoreMatch.player_2_reg_id)}
              </p>

              <form onSubmit={handleSaveMatchScore} className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-xs text-slate-400 font-semibold text-center">
                  <span>Set</span>
                  <span className="truncate">{regName(scoreMatch.player_1_reg_id)}</span>
                  <span className="truncate">{regName(scoreMatch.player_2_reg_id)}</span>
                </div>

                {sets.map((s, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-2 items-center">
                    <span className="text-xs text-slate-300 text-center">Set {idx + 1}</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={s.p1}
                      onChange={(e) => {
                        const next = [...sets]
                        next[idx] = { ...next[idx], p1: Number(e.target.value) || 0 }
                        setSets(next)
                      }}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white text-center"
                    />
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={s.p2}
                      onChange={(e) => {
                        const next = [...sets]
                        next[idx] = { ...next[idx], p2: Number(e.target.value) || 0 }
                        setSets(next)
                      }}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white text-center"
                    />
                  </div>
                ))}

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setScoreMatch(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    Simpan Skor
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Kelola Pertemuan Beregu */}
        {tieMatch && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-2xl w-full p-6 border border-slate-700 max-h-[90vh] overflow-y-auto space-y-4">
              <div className="flex justify-between items-start gap-4">
                <div>
                  <h2 className="text-lg font-bold">Pertemuan Beregu</h2>
                  <p className="text-xs text-indigo-300 mt-0.5">
                    {regName(tieMatch.player_1_reg_id)} vs {regName(tieMatch.player_2_reg_id)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTieMatch(null)}
                  className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300"
                >
                  Tutup
                </button>
              </div>

              <div className="space-y-3">
                {submatches.map((sub) => {
                  const r1Roster = teamRoster(tieMatch.player_1_reg_id)
                  const r2Roster = teamRoster(tieMatch.player_2_reg_id)
                  const isEditingScore = activeSubId === sub.id

                  return (
                    <div
                      key={sub.id}
                      className="bg-slate-900/60 border border-slate-700 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-bold text-white">
                          {sub.label ?? `Partai ${sub.sub_order}`}
                        </span>
                        <span className="text-xs text-slate-400">
                          {sub.status === 'finished'
                            ? `Selesai (${sub.score}) • Regu ${sub.winner_side} Menang`
                            : 'Terjadwal'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="space-y-1.5">
                          <label className="text-slate-400 block">
                            Line-up {regName(tieMatch.player_1_reg_id)}
                          </label>
                          <select
                            value={sub.team_1_athlete_1_id ?? ''}
                            onChange={(e) =>
                              void handleUpdateSubLineup(sub.id, {
                                team_1_athlete_1_id: e.target.value || null,
                              })
                            }
                            className="w-full rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-white"
                          >
                            <option value="">-- Pilih Pemain 1 --</option>
                            {r1Roster.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.full_name}
                              </option>
                            ))}
                          </select>
                          {sub.match_type === 'double' && (
                            <select
                              value={sub.team_1_athlete_2_id ?? ''}
                              onChange={(e) =>
                                void handleUpdateSubLineup(sub.id, {
                                  team_1_athlete_2_id: e.target.value || null,
                                })
                              }
                              className="w-full rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-white"
                            >
                              <option value="">-- Pilih Pemain 2 --</option>
                              {r1Roster.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.full_name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-slate-400 block">
                            Line-up {regName(tieMatch.player_2_reg_id)}
                          </label>
                          <select
                            value={sub.team_2_athlete_1_id ?? ''}
                            onChange={(e) =>
                              void handleUpdateSubLineup(sub.id, {
                                team_2_athlete_1_id: e.target.value || null,
                              })
                            }
                            className="w-full rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-white"
                          >
                            <option value="">-- Pilih Pemain 1 --</option>
                            {r2Roster.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.full_name}
                              </option>
                            ))}
                          </select>
                          {sub.match_type === 'double' && (
                            <select
                              value={sub.team_2_athlete_2_id ?? ''}
                              onChange={(e) =>
                                void handleUpdateSubLineup(sub.id, {
                                  team_2_athlete_2_id: e.target.value || null,
                                })
                              }
                              className="w-full rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-white"
                            >
                              <option value="">-- Pilih Pemain 2 --</option>
                              {r2Roster.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.full_name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>

                      {isEditingScore ? (
                        <div className="space-y-2 pt-2 border-t border-slate-700">
                          {subSets.map((s, idx) => (
                            <div key={idx} className="grid grid-cols-3 gap-2 items-center text-xs">
                              <span className="text-slate-400">Set {idx + 1}</span>
                              <input
                                type="number"
                                min={0}
                                max={30}
                                value={s.p1}
                                onChange={(e) => {
                                  const next = [...subSets]
                                  next[idx] = { ...next[idx], p1: Number(e.target.value) || 0 }
                                  setSubSets(next)
                                }}
                                className="rounded bg-slate-800 border border-slate-700 px-2 py-1 text-white text-center"
                              />
                              <input
                                type="number"
                                min={0}
                                max={30}
                                value={s.p2}
                                onChange={(e) => {
                                  const next = [...subSets]
                                  next[idx] = { ...next[idx], p2: Number(e.target.value) || 0 }
                                  setSubSets(next)
                                }}
                                className="rounded bg-slate-800 border border-slate-700 px-2 py-1 text-white text-center"
                              />
                            </div>
                          ))}
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveSubId(null)}
                              className="rounded bg-slate-700 px-3 py-1 text-xs text-slate-300"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSaveSubScore(sub)}
                              className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                            >
                              Simpan Skor Partai
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              const existing = parseScoreDetail(sub.score_detail)
                              setSubSets([
                                existing[0] ?? { p1: 0, p2: 0 },
                                existing[1] ?? { p1: 0, p2: 0 },
                                existing[2] ?? { p1: 0, p2: 0 },
                              ])
                              setActiveSubId(sub.id)
                            }}
                            className="rounded bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500"
                          >
                            Input Skor Partai
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
        {/* Modal Draw Wizard ala Badminton Tournament Planner */}
        {showDrawWizard && selectedCategory && (
          <DrawWizardModal
            category={selectedCategory}
            tournament={selectedTournament}
            participants={categoryParticipants}
            athletesById={athletesById}
            hasExistingMatches={categoryMatches.length > 0}
            busy={busy}
            onClose={() => setShowDrawWizard(false)}
            onConfirm={(res) => void executeDrawWizard(res)}
          />
        )}

        {/* Modal Unduh Jadwal Pertandingan (PDF) */}
        {showSchedulePdfModal && selectedCategory && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-md w-full p-6 border border-slate-700 space-y-4">
              <div>
                <h2 className="text-lg font-bold">Unduh Jadwal Pertandingan (PDF)</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Format A4 Landscape resmi (Time, Event, Court, Location, Round, Team 1 vs Team 2).
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Lingkup Jadwal
                  </label>
                  <select
                    value={schedulePdfScope}
                    onChange={(e) => {
                      setSchedulePdfScope(e.target.value as 'tournament' | 'category')
                      setSchedulePdfDate('')
                    }}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="tournament">
                      Semua Kategori di {selectedTournament?.title ?? 'Turnamen Ini'}
                    </option>
                    <option value="category">Hanya Kategori: {selectedCategory.name}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Pilih Tanggal Pertandingan
                  </label>
                  <select
                    value={schedulePdfDate}
                    onChange={(e) => setSchedulePdfDate(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="">
                      Semua Hari ({availableScheduleDates.length} hari terjadwal)
                    </option>
                    {availableScheduleDates.map((dKey) => (
                      <option key={dKey} value={dKey}>
                        {dKey}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={schedulePdfIncludeUnscheduled}
                    onChange={(e) => setSchedulePdfIncludeUnscheduled(e.target.checked)}
                    className="mt-0.5 rounded border-slate-600"
                  />
                  <span>
                    Sertakan pertandingan yang belum diatur jamnya (hanya berlaku bila pilih Semua
                    Hari)
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSchedulePdfModal(false)}
                  className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleExportSchedulePdf()}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 transition disabled:opacity-50"
                >
                  {exportingPdf ? 'Membuat PDF...' : '⬇ Unduh PDF Jadwal'}
                </button>
              </div>
            </div>
          </div>
        )}

        {showAutoScheduleModal && selectedTournament && (
          <AutoScheduleModal
            tournament={selectedTournament}
            selectedCategory={selectedCategory}
            tournamentCategoryIds={tournamentCategoryIds}
            availableCourtLabels={tournamentTvCourts.map((c) => c.label)}
            defaultPolicy={schedulePolicy}
            ctx={scheduleContext}
            busy={busy}
            onClose={() => setShowAutoScheduleModal(false)}
            onApply={(assignments, usedPolicy) =>
              void handleApplyAutoSchedule(assignments, usedPolicy)
            }
          />
        )}

        {showTvCodesModal && selectedTournament && (
          <ManageTvCodesModal
            tournament={selectedTournament}
            onClose={() => setShowTvCodesModal(false)}
            onChanged={refresh}
          />
        )}

        <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      </div>
    </div>
  )
}
