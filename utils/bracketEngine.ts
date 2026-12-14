import type { Tables, TablesInsert } from '@/utils/database.types'

export type SetScore = {
  p1: number
  p2: number
}

export type ScoreEvaluation = {
  valid: boolean
  error?: string
  winnerSide?: 1 | 2
  setsP1: number
  setsP2: number
  pointsP1: number
  pointsP2: number
  formatted: string
  detail: SetScore[]
}

export function validateAndComputeBadmintonScore(sets: SetScore[]): ScoreEvaluation {
  const nonEmpty = sets.filter((s) => !(s.p1 === 0 && s.p2 === 0))
  if (nonEmpty.length < 2) {
    return {
      valid: false,
      error: 'Minimal isi 2 set pertandingan (best of 3).',
      setsP1: 0,
      setsP2: 0,
      pointsP1: 0,
      pointsP2: 0,
      formatted: '',
      detail: [],
    }
  }

  let setsP1 = 0
  let setsP2 = 0
  let pointsP1 = 0
  let pointsP2 = 0

  for (let i = 0; i < nonEmpty.length; i++) {
    const { p1, p2 } = nonEmpty[i]
    if (setsP1 === 2 || setsP2 === 2) {
      return {
        valid: false,
        error: 'Pertandingan sudah selesai dalam 2 set, set ke-3 tidak perlu diisi.',
        setsP1,
        setsP2,
        pointsP1,
        pointsP2,
        formatted: '',
        detail: [],
      }
    }

    if (p1 < 0 || p2 < 0 || p1 > 30 || p2 > 30) {
      return {
        valid: false,
        error: `Skor Set ${i + 1} harus di antara 0 sampai 30.`,
        setsP1,
        setsP2,
        pointsP1,
        pointsP2,
        formatted: '',
        detail: [],
      }
    }

    if (p1 === p2) {
      return {
        valid: false,
        error: `Skor Set ${i + 1} tidak boleh seri.`,
        setsP1,
        setsP2,
        pointsP1,
        pointsP2,
        formatted: '',
        detail: [],
      }
    }

    const high = Math.max(p1, p2)
    const low = Math.min(p1, p2)
    const validNormal = high === 21 && high - low >= 2
    const validDeuce = high > 21 && high < 30 && high - low === 2 && low >= 20
    const validCap = high === 30 && (low === 28 || low === 29)

    if (!validNormal && !validDeuce && !validCap) {
      return {
        valid: false,
        error: `Skor Set ${i + 1} (${p1}-${p2}) belum memenuhi aturan 21 poin badminton (deuce selisih 2, maks 30).`,
        setsP1,
        setsP2,
        pointsP1,
        pointsP2,
        formatted: '',
        detail: [],
      }
    }

    pointsP1 += p1
    pointsP2 += p2
    if (p1 > p2) setsP1 += 1
    else setsP2 += 1
  }

  if (setsP1 < 2 && setsP2 < 2) {
    return {
      valid: false,
      error: 'Belum ada pemenang (salah satu pihak harus menang 2 set).',
      setsP1,
      setsP2,
      pointsP1,
      pointsP2,
      formatted: '',
      detail: [],
    }
  }

  return {
    valid: true,
    winnerSide: setsP1 === 2 ? 1 : 2,
    setsP1,
    setsP2,
    pointsP1,
    pointsP2,
    formatted: nonEmpty.map((s) => `${s.p1}-${s.p2}`).join(', '),
    detail: nonEmpty,
  }
}

export function parseScoreDetail(raw: unknown): SetScore[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(
      (item): item is { p1: number; p2: number } =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Record<string, unknown>).p1 === 'number' &&
        typeof (item as Record<string, unknown>).p2 === 'number'
    )
    .map((item) => ({ p1: item.p1, p2: item.p2 }))
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function knockoutRoundLabel(roundNumber: number, totalRounds: number): string {
  const remaining = totalRounds - roundNumber
  if (remaining === 0) return 'Final'
  if (remaining === 1) return 'Semifinal'
  if (remaining === 2) return 'Perempat Final'
  if (remaining === 3) return 'Babak 16 Besar'
  if (remaining === 4) return 'Babak 32 Besar'
  return `Ronde ${roundNumber}`
}

/**
 * Menghasilkan daftar match knockout dari Final turun ke Ronde 1 agar
 * setiap `next_match_id` sudah tersedia saat insert bertahap.
 */
export function buildKnockoutMatches(
  categoryId: string,
  participantRegIds: string[]
): TablesInsert<'matches'>[] {
  const n = participantRegIds.length
  if (n < 2) {
    throw new Error('Minimal dibutuhkan 2 peserta terverifikasi untuk membuat bagan.')
  }

  let bracketSize = 2
  while (bracketSize < n) bracketSize *= 2

  const totalRounds = Math.log2(bracketSize)
  const matchesByRound: TablesInsert<'matches'>[][] = []

  // Buat kerangka dari Ronde 1..totalRounds dulu untuk mendapatkan ID & link
  const idsByRound: string[][] = []
  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r)
    idsByRound.push(Array.from({ length: matchCount }, () => crypto.randomUUID()))
  }

  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = idsByRound[r - 1].length
    const label = knockoutRoundLabel(r, totalRounds)
    const roundRows: TablesInsert<'matches'>[] = []

    for (let m = 0; m < matchCount; m++) {
      const nextMatchId = r < totalRounds ? idsByRound[r][Math.floor(m / 2)] : null
      const nextSlot = r < totalRounds ? (m % 2 === 0 ? 1 : 2) : null

      roundRows.push({
        id: idsByRound[r - 1][m],
        category_id: categoryId,
        stage: 'knockout',
        round: label,
        round_number: r,
        match_number: m + 1,
        next_match_id: nextMatchId,
        next_slot: nextSlot,
        player_1_reg_id: null,
        player_2_reg_id: null,
        winner_reg_id: null,
        is_bye: false,
        status: 'scheduled',
      })
    }
    matchesByRound.push(roundRows)
  }

  // Isi Ronde 1 dengan distribusi BYE seimbang di paruh atas & bawah bagan
  const r1Count = matchesByRound[0].length
  for (let i = 0; i < r1Count; i++) {
    matchesByRound[0][i].player_1_reg_id = participantRegIds[i]
  }

  const remaining = participantRegIds.slice(r1Count)
  const fillOrder: number[] = []
  const half = Math.ceil(r1Count / 2)
  for (let i = 0; i < half; i++) {
    fillOrder.push(i)
    if (i + half < r1Count) fillOrder.push(i + half)
  }

  remaining.forEach((regId, idx) => {
    const matchIndex = fillOrder[idx]
    matchesByRound[0][matchIndex].player_2_reg_id = regId
  })

  // Selesaikan match BYE di Ronde 1 dan langsung majukan ke Ronde 2
  for (let i = 0; i < r1Count; i++) {
    const m = matchesByRound[0][i]
    if (m.player_1_reg_id && !m.player_2_reg_id) {
      m.is_bye = true
      m.status = 'finished'
      m.winner_reg_id = m.player_1_reg_id
      m.score = 'BYE'

      if (matchesByRound.length > 1) {
        const nextIdx = Math.floor(i / 2)
        if (i % 2 === 0) {
          matchesByRound[1][nextIdx].player_1_reg_id = m.player_1_reg_id
        } else {
          matchesByRound[1][nextIdx].player_2_reg_id = m.player_1_reg_id
        }
      }
    }
  }

  // Kembalikan berurutan dari Final -> Ronde 1 agar insert FK `next_match_id` aman
  return matchesByRound.reverse().flat()
}

export type GeneratedGroupPlan = {
  groups: TablesInsert<'groups'>[]
  members: TablesInsert<'group_members'>[]
  matches: TablesInsert<'matches'>[]
}

/**
 * Membagi peserta ke grup/pool seimbang dan membuat jadwal round-robin tiap grup.
 */
export function buildGroupStagePlan(
  categoryId: string,
  participantRegIds: string[],
  groupSize: number
): GeneratedGroupPlan {
  const n = participantRegIds.length
  if (n < 2) {
    throw new Error('Minimal dibutuhkan 2 peserta terverifikasi untuk membuat fase grup.')
  }

  const safeSize = Math.max(2, groupSize)
  let groupCount = Math.max(1, Math.ceil(n / safeSize))
  while (groupCount > 1 && Math.floor(n / groupCount) < 2) {
    groupCount -= 1
  }

  const groups: TablesInsert<'groups'>[] = []
  const buckets: string[][] = Array.from({ length: groupCount }, () => [])

  participantRegIds.forEach((regId, idx) => {
    buckets[idx % groupCount].push(regId)
  })

  const members: TablesInsert<'group_members'>[] = []
  const matches: TablesInsert<'matches'>[] = []

  buckets.forEach((bucket, gIdx) => {
    const groupId = crypto.randomUUID()
    const letter = String.fromCharCode(65 + gIdx)
    const groupName = `Grup ${letter}`

    groups.push({
      id: groupId,
      category_id: categoryId,
      name: groupName,
      group_order: gIdx + 1,
    })

    bucket.forEach((regId, seedIdx) => {
      members.push({
        group_id: groupId,
        registration_id: regId,
        seed: seedIdx + 1,
      })
    })

    // Circle method untuk jadwal round-robin yang seimbang per ronde
    const list: (string | null)[] = [...bucket]
    if (list.length % 2 === 1) list.push(null)
    const totalRounds = list.length - 1
    let matchCounter = 1

    for (let round = 1; round <= totalRounds; round++) {
      for (let i = 0; i < list.length / 2; i++) {
        const p1 = list[i]
        const p2 = list[list.length - 1 - i]
        if (p1 && p2) {
          matches.push({
            id: crypto.randomUUID(),
            category_id: categoryId,
            group_id: groupId,
            stage: 'group',
            round: groupName,
            round_number: round,
            match_number: matchCounter++,
            player_1_reg_id: p1,
            player_2_reg_id: p2,
            status: 'scheduled',
          })
        }
      }
      // Putar semua elemen kecuali index 0
      const last = list.pop()
      if (last !== undefined) {
        list.splice(1, 0, last)
      }
    }
  })

  return { groups, members, matches }
}

export type GroupStandingRow = {
  registrationId: string
  played: number
  won: number
  lost: number
  setsWon: number
  setsLost: number
  pointsWon: number
  pointsLost: number
}

export function computeGroupStandings(
  memberRegIds: string[],
  groupMatches: Tables<'matches'>[]
): GroupStandingRow[] {
  const stats = new Map<string, GroupStandingRow>()
  for (const regId of memberRegIds) {
    stats.set(regId, {
      registrationId: regId,
      played: 0,
      won: 0,
      lost: 0,
      setsWon: 0,
      setsLost: 0,
      pointsWon: 0,
      pointsLost: 0,
    })
  }

  const finished = groupMatches.filter((m) => m.status === 'finished' && m.winner_reg_id)

  for (const m of finished) {
    if (!m.player_1_reg_id || !m.player_2_reg_id) continue
    const s1 = stats.get(m.player_1_reg_id)
    const s2 = stats.get(m.player_2_reg_id)
    if (!s1 || !s2) continue

    s1.played += 1
    s2.played += 1

    if (m.winner_reg_id === m.player_1_reg_id) {
      s1.won += 1
      s2.lost += 1
    } else if (m.winner_reg_id === m.player_2_reg_id) {
      s2.won += 1
      s1.lost += 1
    }

    const detail = parseScoreDetail(m.score_detail)
    for (const set of detail) {
      s1.pointsWon += set.p1
      s1.pointsLost += set.p2
      s2.pointsWon += set.p2
      s2.pointsLost += set.p1
      if (set.p1 > set.p2) {
        s1.setsWon += 1
        s2.setsLost += 1
      } else if (set.p2 > set.p1) {
        s2.setsWon += 1
        s1.setsLost += 1
      }
    }
  }

  const rows = Array.from(stats.values())

  const headToHeadWinner = (aId: string, bId: string): string | null => {
    const direct = finished.find(
      (m) =>
        (m.player_1_reg_id === aId && m.player_2_reg_id === bId) ||
        (m.player_1_reg_id === bId && m.player_2_reg_id === aId)
    )
    return direct?.winner_reg_id ?? null
  }

  rows.sort((a, b) => {
    if (b.won !== a.won) return b.won - a.won
    const setDiffA = a.setsWon - a.setsLost
    const setDiffB = b.setsWon - b.setsLost
    if (setDiffB !== setDiffA) return setDiffB - setDiffA
    const ptDiffA = a.pointsWon - a.pointsLost
    const ptDiffB = b.pointsWon - b.pointsLost
    if (ptDiffB !== ptDiffA) return ptDiffB - ptDiffA
    const h2h = headToHeadWinner(a.registrationId, b.registrationId)
    if (h2h === a.registrationId) return -1
    if (h2h === b.registrationId) return 1
    return b.pointsWon - a.pointsWon
  })

  return rows
}

/**
 * Mengambil peserta lolos per grup dengan cross-seeding agar juara/runner-up
 * satu grup tidak langsung bertemu di babak awal knockout.
 */
export function selectAdvancingCrossSeeded(
  orderedGroups: { groupId: string; standings: GroupStandingRow[] }[],
  advancePerGroup: number
): string[] {
  const qualifiers: string[] = []
  const totalGroups = orderedGroups.length
  if (totalGroups === 0) return qualifiers

  if (totalGroups === 1) {
    return orderedGroups[0].standings
      .slice(0, advancePerGroup)
      .map((r) => r.registrationId)
  }

  // Untuk >= 2 grup, pasangkan secara silang: (A1, B2), (B1, A2), dst.
  for (let g = 0; g < totalGroups; g += 2) {
    const gA = orderedGroups[g]?.standings ?? []
    const gB = orderedGroups[g + 1]?.standings ?? []

    for (let rank = 0; rank < advancePerGroup; rank++) {
      const oppRank = advancePerGroup - 1 - rank
      const aPick = gA[rank]?.registrationId
      const bPick = gB[oppRank]?.registrationId
      if (aPick) qualifiers.push(aPick)
      if (bPick) qualifiers.push(bPick)
    }
  }

  return Array.from(new Set(qualifiers))
}
