import type { Tables } from '@/utils/database.types'
import { normalizeCourtName } from '@/utils/tvAccessCode'

export type SchedulePolicy = {
  /** Estimasi durasi 1 pertandingan (menit), default 35 menit */
  matchDurationMinutes: number
  /** Jeda istirahat minimal atlet setelah selesai bertanding (menit), default 30 menit */
  athleteRestMinutes: number
}

export const DEFAULT_SCHEDULE_POLICY: SchedulePolicy = {
  matchDurationMinutes: 35,
  athleteRestMinutes: 30,
}

export type ScheduleConflict = {
  type: 'court' | 'athlete_rest' | 'round_order' | 'referee'
  severity: 'error' | 'warning'
  message: string
  relatedMatchId: string
}

export type ScheduleContext = {
  allMatches: Tables<'matches'>[]
  categoriesById: Map<string, Tables<'categories'>>
  registrationsById: Map<string, Tables<'registrations'>>
  athletesById: Map<string, Tables<'athletes'>>
  teamMembersByRegId: Map<string, Tables<'team_members'>[]>
  refereesById?: Map<string, Tables<'profiles'>>
}

function formatClock(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function formatDateClock(ms: number): string {
  const d = new Date(ms)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm} ${formatClock(ms)}`
}

/**
 * Mengambil seluruh athlete_id yang terlibat pada suatu pertandingan (Tunggal, Ganda, maupun Beregu).
 */
export function getMatchAthleteIds(
  match: Tables<'matches'>,
  ctx: Pick<ScheduleContext, 'registrationsById' | 'teamMembersByRegId'>
): string[] {
  const ids = new Set<string>()
  const regIds = [match.player_1_reg_id, match.player_2_reg_id]

  for (const regId of regIds) {
    if (!regId) continue
    const reg = ctx.registrationsById.get(regId)
    if (reg) {
      if (reg.athlete_1_id) ids.add(reg.athlete_1_id)
      if (reg.athlete_2_id) ids.add(reg.athlete_2_id)
    }
    const members = ctx.teamMembersByRegId.get(regId)
    if (members) {
      for (const tm of members) {
        ids.add(tm.athlete_id)
      }
    }
  }

  return Array.from(ids)
}

/**
 * Memeriksa seluruh potensi bentrok saat menjadwalkan 1 pertandingan:
 * 1. Bentrok Lapangan (dalam turnamen yang sama, jarak mulai < matchDurationMinutes)
 * 2. Bentrok Jeda Istirahat Atlet (lintas kategori / kategori sama, jarak mulai < matchDuration + athleteRest)
 * 3. Bentrok Urutan Babak (babak lanjutan dijadwalkan sebelum babak sebelumnya + durasi + istirahat)
 * 4. Bentrok Wasit (wasit sama bertugas di lapangan lain pada rentang < matchDurationMinutes)
 */
export function detectScheduleConflicts(
  targetMatch: Tables<'matches'>,
  proposedTimeIso: string | null,
  proposedCourt: string | null,
  proposedRefereeId: string | null,
  policy: SchedulePolicy,
  ctx: ScheduleContext
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = []
  if (!proposedTimeIso) return conflicts

  const targetMs = new Date(proposedTimeIso).getTime()
  if (Number.isNaN(targetMs)) return conflicts

  const durationMs = Math.max(10, policy.matchDurationMinutes) * 60_000
  const minAthleteGapMs =
    (Math.max(10, policy.matchDurationMinutes) + Math.max(0, policy.athleteRestMinutes)) * 60_000

  const targetCat = ctx.categoriesById.get(targetMatch.category_id)
  const targetTourId = targetCat?.tournament_id ?? null
  const targetCourtNorm = normalizeCourtName(proposedCourt)
  const targetAthleteIds = new Set(getMatchAthleteIds(targetMatch, ctx))

  for (const other of ctx.allMatches) {
    if (other.id === targetMatch.id || other.is_bye || !other.scheduled_time) continue
    const otherMs = new Date(other.scheduled_time).getTime()
    if (Number.isNaN(otherMs)) continue

    const otherCat = ctx.categoriesById.get(other.category_id)
    const otherTourId = otherCat?.tournament_id ?? null
    const diffMs = Math.abs(targetMs - otherMs)
    const otherLabel = `${otherCat?.name ?? 'Kategori'} (${other.round} #${other.match_number})`

    // 1. Proteksi Lapangan (di turnamen yang sama)
    if (
      targetCourtNorm &&
      targetTourId &&
      otherTourId === targetTourId &&
      normalizeCourtName(other.court_name) === targetCourtNorm &&
      diffMs < durationMs
    ) {
      const endMs = otherMs + durationMs
      conflicts.push({
        type: 'court',
        severity: 'error',
        relatedMatchId: other.id,
        message: `Bentrok ${proposedCourt}: sudah digunakan ${otherLabel} pukul ${formatDateClock(
          otherMs
        )}–${formatClock(endMs)} (butuh jarak min. ${policy.matchDurationMinutes} menit).`,
      })
    }

    // 2. Proteksi Jeda Istirahat Atlet (lintas kategori maupun kategori sama)
    if (targetAthleteIds.size > 0 && diffMs < minAthleteGapMs) {
      const otherAthletes = getMatchAthleteIds(other, ctx)
      const overlappingNames = otherAthletes
        .filter((aid) => targetAthleteIds.has(aid))
        .map((aid) => ctx.athletesById.get(aid)?.full_name ?? 'Atlet')

      if (overlappingNames.length > 0) {
        const earliestAfterMs = otherMs + minAthleteGapMs
        const uniqueNames = Array.from(new Set(overlappingNames)).join(', ')
        conflicts.push({
          type: 'athlete_rest',
          severity: 'error',
          relatedMatchId: other.id,
          message: `Kurang jeda istirahat untuk ${uniqueNames}: bertanding di ${otherLabel} pukul ${formatDateClock(
            otherMs
          )} (estimasi selesai ${formatClock(otherMs + durationMs)}, jeda ${
            policy.athleteRestMinutes
          } mnt → aman mulai ${formatClock(earliestAfterMs)}).`,
        })
      }
    }

    // 3. Proteksi Urutan Babak (Parent Match -> Next Match)
    if (other.next_match_id === targetMatch.id && targetMs < otherMs + minAthleteGapMs) {
      conflicts.push({
        type: 'round_order',
        severity: 'error',
        relatedMatchId: other.id,
        message: `Urutan babak bentrok: laga sebelumnya (${otherLabel}) mulai pukul ${formatDateClock(
          otherMs
        )}, babak lanjutan minimal mulai pukul ${formatClock(otherMs + minAthleteGapMs)}.`,
      })
    }
    if (targetMatch.next_match_id === other.id && otherMs < targetMs + minAthleteGapMs) {
      conflicts.push({
        type: 'round_order',
        severity: 'error',
        relatedMatchId: other.id,
        message: `Urutan babak bentrok: babak berikutnya (${otherLabel}) dijadwalkan pukul ${formatDateClock(
          otherMs
        )}, terlalu dekat dengan laga ini.`,
      })
    }

    // 4. Proteksi Wasit (warning bila wasit bertugas ganda di waktu beririsan)
    if (
      proposedRefereeId &&
      other.referee_id &&
      proposedRefereeId === other.referee_id &&
      diffMs < durationMs
    ) {
      const refName = ctx.refereesById?.get(proposedRefereeId)?.full_name ?? 'Wasit'
      conflicts.push({
        type: 'referee',
        severity: 'warning',
        relatedMatchId: other.id,
        message: `Bentrok Wasit (${refName}): sedang bertugas di ${otherLabel} (${
          other.court_name || 'Lapangan'
        }) pukul ${formatDateClock(otherMs)}.`,
      })
    }
  }

  return conflicts
}

/**
 * Mencari waktu aman terdekat (kelipatan 5 menit) pada lapangan & tanggal yang dipilih
 * tanpa bentrok lapangan, jeda istirahat atlet, maupun urutan babak.
 */
export function findNearestSafeTimeIso(
  targetMatch: Tables<'matches'>,
  startingTimeIso: string,
  courtName: string,
  refereeId: string | null,
  policy: SchedulePolicy,
  ctx: ScheduleContext,
  maxSearchMinutes = 720
): string | null {
  const baseMs = new Date(startingTimeIso).getTime()
  if (Number.isNaN(baseMs)) return null

  const stepMs = 5 * 60_000
  const maxSteps = Math.ceil(maxSearchMinutes / 5)

  for (let i = 0; i <= maxSteps; i++) {
    const candidateIso = new Date(baseMs + i * stepMs).toISOString()
    const conflicts = detectScheduleConflicts(
      targetMatch,
      candidateIso,
      courtName,
      refereeId,
      policy,
      ctx
    ).filter((c) => c.severity === 'error')

    if (conflicts.length === 0) {
      return candidateIso
    }
  }
  return null
}

export type AutoScheduleInput = {
  /** Tanggal lokal 'YYYY-MM-DD' */
  dateStr: string
  /** Jam mulai 'HH:mm', mis. '09:00' */
  startTime: string
  /** Jam selesai 'HH:mm', mis. '22:00' */
  endTime: string
  /** Opsional jam jeda / istirahat (mis. ISHOMA '12:00' - '13:00') */
  breakStart?: string
  breakEnd?: string
  /** Daftar nama lapangan yang tersedia */
  courts: string[]
  /** Daftar pertandingan yang ingin dijadwalkan */
  targetMatches: Tables<'matches'>[]
  /** Jika true, timpa jadwal lama pada targetMatches; jika false, hanya yang belum punya jam */
  overwriteExisting: boolean
  policy: SchedulePolicy
}

export type PlannedScheduleAssignment = {
  matchId: string
  match: Tables<'matches'>
  courtName: string
  scheduledTimeIso: string
  clockLabel: string
}

export type AutoSchedulePlanResult = {
  slotStartTimes: Date[]
  slotsPerCourt: number
  totalCapacity: number
  candidateCount: number
  assignments: PlannedScheduleAssignment[]
  unscheduledMatches: Tables<'matches'>[]
  unscheduledReasons: Map<string, string>
}

function parseLocalDateTime(dateStr: string, hhmm: string): Date | null {
  const [y, m, d] = dateStr.split('-').map(Number)
  const [hh, mm] = hhmm.split(':').map(Number)
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null
  return new Date(y, m - 1, d, hh, mm, 0, 0)
}

/**
 * Menghitung daftar slot waktu mulai per lapangan dalam 1 hari berdasarkan
 * rentang jam (mis. 09:00 - 22:00), durasi per pertandingan (mis. 35 menit),
 * serta jam istirahat opsional.
 */
export function computeDailyTimeSlots(
  dateStr: string,
  startTime: string,
  endTime: string,
  matchDurationMinutes: number,
  breakStart?: string,
  breakEnd?: string
): Date[] {
  const start = parseLocalDateTime(dateStr, startTime)
  const end = parseLocalDateTime(dateStr, endTime)
  if (!start || !end) return []

  const durMs = Math.max(10, matchDurationMinutes) * 60_000
  const bStart = breakStart ? parseLocalDateTime(dateStr, breakStart) : null
  const bEnd = breakEnd ? parseLocalDateTime(dateStr, breakEnd) : null
  const hasBreak = Boolean(bStart && bEnd && bEnd.getTime() > bStart.getTime())

  const slots: Date[] = []
  let cursor = start.getTime()
  const endMs = end.getTime()

  while (cursor + durMs <= endMs) {
    if (hasBreak && bStart && bEnd) {
      const slotEnd = cursor + durMs
      // Jika slot beririsan dengan jam istirahat, lompat tepat ke akhir istirahat
      if (cursor < bEnd.getTime() && slotEnd > bStart.getTime()) {
        cursor = bEnd.getTime()
        continue
      }
    }
    slots.push(new Date(cursor))
    cursor += durMs
  }

  return slots
}

/**
 * Mesin Penjadwalan Massal Otomatis Per Hari:
 * - Mengisi slot lapangan secara paralel (Lapangan 1, 2, 3, ...)
 * - Memproteksi bentrok lapangan (jarak >= matchDurationMinutes)
 * - Memproteksi jeda istirahat atlet lintas kategori (jarak >= matchDuration + athleteRest)
 * - Memproteksi urutan babak knockout (parent match harus selesai + istirahat sebelum babak lanjut)
 */
export function buildAutoSchedulePlan(
  input: AutoScheduleInput,
  ctx: ScheduleContext
): AutoSchedulePlanResult {
  const cleanCourts = input.courts.map((c) => c.trim()).filter(Boolean)
  const slotStartTimes = computeDailyTimeSlots(
    input.dateStr,
    input.startTime,
    input.endTime,
    input.policy.matchDurationMinutes,
    input.breakStart,
    input.breakEnd
  )

  const slotsPerCourt = slotStartTimes.length
  const totalCapacity = slotsPerCourt * cleanCourts.length

  const candidates = input.targetMatches.filter((m) => {
    if (m.is_bye || m.status === 'finished' || m.status === 'ongoing') return false
    if (!input.overwriteExisting && m.scheduled_time) return false
    return true
  })

  if (cleanCourts.length === 0 || slotStartTimes.length === 0 || candidates.length === 0) {
    return {
      slotStartTimes,
      slotsPerCourt,
      totalCapacity,
      candidateCount: candidates.length,
      assignments: [],
      unscheduledMatches: candidates,
      unscheduledReasons: new Map(),
    }
  }

  // Hitung jumlah penampilan per atlet agar atlet multi-kategori diprioritaskan lebih awal
  const athleteMatchFrequency = new Map<string, number>()
  for (const m of candidates) {
    for (const aid of getMatchAthleteIds(m, ctx)) {
      athleteMatchFrequency.set(aid, (athleteMatchFrequency.get(aid) ?? 0) + 1)
    }
  }

  // Urutkan kandidat: stage grup/ronde awal dulu, lalu laga dengan atlet paling sibuk, lalu match_number
  const sortedCandidates = [...candidates].sort((a, b) => {
    const stageRank = (s: string) => (s === 'group' ? 0 : 1)
    if (stageRank(a.stage) !== stageRank(b.stage)) return stageRank(a.stage) - stageRank(b.stage)
    if (a.round_number !== b.round_number) return a.round_number - b.round_number

    const freqA = Math.max(
      0,
      ...getMatchAthleteIds(a, ctx).map((id) => athleteMatchFrequency.get(id) ?? 0)
    )
    const freqB = Math.max(
      0,
      ...getMatchAthleteIds(b, ctx).map((id) => athleteMatchFrequency.get(id) ?? 0)
    )
    if (freqB !== freqA) return freqB - freqA

    return a.match_number - b.match_number
  })

  // Buat salinan virtual semua match (kosongkan jadwal lama pada target jika overwriteExisting)
  const candidateIds = new Set(sortedCandidates.map((m) => m.id))
  const virtualMatches: Tables<'matches'>[] = ctx.allMatches.map((m) =>
    input.overwriteExisting && candidateIds.has(m.id)
      ? { ...m, scheduled_time: null, court_name: null }
      : { ...m }
  )
  const virtualById = new Map(virtualMatches.map((m) => [m.id, m]))
  const virtualCtx: ScheduleContext = {
    ...ctx,
    allMatches: virtualMatches,
  }

  // Peta parent match -> daftar match pendahulu (untuk memastikan babak lanjutan tidak melompati parent)
  const parentsByNextId = new Map<string, Tables<'matches'>[]>()
  for (const m of virtualMatches) {
    if (m.next_match_id && !m.is_bye) {
      const list = parentsByNextId.get(m.next_match_id) ?? []
      list.push(m)
      parentsByNextId.set(m.next_match_id, list)
    }
  }

  const remaining = [...sortedCandidates]
  const assignments: PlannedScheduleAssignment[] = []

  // Isi slot demi slot secara kronologis (09:00 Lap 1, Lap 2, Lap 3 -> 09:35 Lap 1, ...)
  for (const slotDate of slotStartTimes) {
    const slotIso = slotDate.toISOString()
    const clockLabel = formatClock(slotDate.getTime())

    for (const court of cleanCourts) {
      if (remaining.length === 0) break

      // Cari kandidat pertama yang bebas bentrok lapangan, atlet, dan urutan babak di slot ini
      let pickedIdx = -1
      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i]
        const vCand = virtualById.get(cand.id) ?? cand

        // Pastikan jika ini babak lanjutan yang parent-nya juga ikut antre tapi belum terjadwal, tunda dulu
        const parents = parentsByNextId.get(cand.id) ?? []
        const hasUnscheduledCandidateParent = parents.some(
          (p) => candidateIds.has(p.id) && !p.scheduled_time && p.status !== 'finished'
        )
        if (hasUnscheduledCandidateParent) continue

        const errs = detectScheduleConflicts(
          vCand,
          slotIso,
          court,
          vCand.referee_id,
          input.policy,
          virtualCtx
        ).filter((c) => c.severity === 'error')

        if (errs.length === 0) {
          pickedIdx = i
          break
        }
      }

      if (pickedIdx >= 0) {
        const picked = remaining.splice(pickedIdx, 1)[0]
        const vPicked = virtualById.get(picked.id)
        if (vPicked) {
          vPicked.scheduled_time = slotIso
          vPicked.court_name = court
        }
        assignments.push({
          matchId: picked.id,
          match: picked,
          courtName: court,
          scheduledTimeIso: slotIso,
          clockLabel,
        })
      }
    }
  }

  const unscheduledReasons = new Map<string, string>()
  for (const m of remaining) {
    const parents = parentsByNextId.get(m.id) ?? []
    const blockedByParent = parents.some(
      (p) => candidateIds.has(p.id) && !p.scheduled_time && p.status !== 'finished'
    )
    if (blockedByParent) {
      unscheduledReasons.set(m.id, 'Menunggu babak sebelumnya terjadwal lebih dulu')
    } else if (assignments.length >= totalCapacity) {
      unscheduledReasons.set(m.id, 'Kapasitas slot waktu hari ini sudah penuh (lanjutkan ke hari berikutnya)')
    } else {
      unscheduledReasons.set(
        m.id,
        'Atlet masih terbentur jeda istirahat pada sisa slot hari ini (jadwalkan di hari/jam berikutnya)'
      )
    }
  }

  return {
    slotStartTimes,
    slotsPerCourt,
    totalCapacity,
    candidateCount: sortedCandidates.length,
    assignments,
    unscheduledMatches: remaining,
    unscheduledReasons,
  }
}
