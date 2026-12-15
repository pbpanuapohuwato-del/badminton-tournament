import type { Json, Tables, TablesInsert } from '@/utils/database.types'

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

export type DrawSettings = {
  draw_size: number
  draw_name: string
  stage: number
  consolation: 'none' | 'first_round'
  footer_type: 'seeding' | 'none'
  columns: {
    club: boolean
    member_id: boolean
    birth_date: boolean
  }
  separate_clubs: boolean
  draw_date: string
  referee_signature: string
  city_country: string
  website: string
  total_seeds: number
}

export function parseDrawSettings(
  raw: Json | null | undefined,
  fallbackName = '',
  fallbackLocation = ''
): DrawSettings {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {}
  const cols =
    obj.columns && typeof obj.columns === 'object' && !Array.isArray(obj.columns)
      ? (obj.columns as Record<string, unknown>)
      : {}

  return {
    draw_size: typeof obj.draw_size === 'number' && obj.draw_size >= 2 ? obj.draw_size : 0,
    draw_name:
      typeof obj.draw_name === 'string' && obj.draw_name.trim()
        ? obj.draw_name.trim()
        : fallbackName,
    stage: typeof obj.stage === 'number' && obj.stage >= 1 ? obj.stage : 1,
    consolation: obj.consolation === 'first_round' ? 'first_round' : 'none',
    footer_type: obj.footer_type === 'none' ? 'none' : 'seeding',
    columns: {
      club: typeof cols.club === 'boolean' ? cols.club : true,
      member_id: typeof cols.member_id === 'boolean' ? cols.member_id : false,
      birth_date: typeof cols.birth_date === 'boolean' ? cols.birth_date : false,
    },
    separate_clubs: typeof obj.separate_clubs === 'boolean' ? obj.separate_clubs : true,
    draw_date: typeof obj.draw_date === 'string' ? obj.draw_date : '',
    referee_signature: typeof obj.referee_signature === 'string' ? obj.referee_signature : '',
    city_country:
      typeof obj.city_country === 'string' && obj.city_country.trim()
        ? obj.city_country.trim()
        : fallbackLocation,
    website: typeof obj.website === 'string' ? obj.website : '',
    total_seeds: typeof obj.total_seeds === 'number' && obj.total_seeds >= 0 ? obj.total_seeds : 0,
  }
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

export function nextPowerOfTwo(n: number): number {
  let size = 2
  while (size < n) size *= 2
  return size
}

export function knockoutRoundLabel(roundNumber: number, totalRounds: number): string {
  const remaining = totalRounds - roundNumber
  if (remaining === 0) return 'Final'
  if (remaining === 1) return 'Semifinals'
  if (remaining === 2) return 'Quarterfinals'
  return `Round ${roundNumber}`
}

export function shortRoundCode(
  roundNumber: number,
  totalRounds: number,
  stage: string,
  fallbackRound?: string
): string {
  if (stage === 'group') {
    return fallbackRound || `Grup`
  }
  const remaining = totalRounds - roundNumber
  if (remaining === 0) return 'Final'
  if (remaining === 1) return 'SF'
  if (remaining === 2) return 'QF'
  const sizeAtRound = Math.pow(2, remaining + 1)
  return `R${sizeAtRound}`
}

export type DrawEntry = {
  registrationId: string
  seed?: number | null
  clubKey?: string | null
}

export type KnockoutDrawOptions = {
  drawSize?: number
  shuffleUnseeded?: boolean
  separateClubs?: boolean
}

/**
 * Mengembalikan daftar posisi anchor (0-indexed) standar BWF / Badminton Tournament Planner
 * yang dikelompokkan per tier unggulan:
 * - Tier 0: Seed 1 (slot 0)
 * - Tier 1: Seed 2 (slot S-1)
 * - Tier 2: Seeds 3/4 (mis. 64-draw: 16, 47)
 * - Tier 3: Seeds 5/8 (mis. 64-draw: 8, 55, 24, 39)
 * - Tier 4: Seeds 9/16 (mis. 64-draw: 4, 59, 12, 51, 20, 43, 28, 35)
 * - dst. hingga semua S/2 match Ronde 1 tercakup tepat satu kali.
 */
export function getBwfAnchorTiers(bracketSize: number): number[][] {
  if (bracketSize <= 2) return [[0]]
  const tiers: number[][] = [[0], [bracketSize - 1]]
  for (let step = bracketSize / 4; step >= 2; step /= 2) {
    const topSlots: number[] = []
    for (let p = step; p < bracketSize / 2; p += step * 2) {
      topSlots.push(p)
    }
    const bottomSlots = topSlots.map((p) => bracketSize - 1 - p)
    const interleaved: number[] = []
    for (let i = 0; i < topSlots.length; i++) {
      interleaved.push(topSlots[i], bottomSlots[i])
    }
    tiers.push(interleaved)
  }
  return tiers
}

function byeOpponentSlot(anchor: number, bracketSize: number): number {
  return anchor < bracketSize / 2 ? anchor + 1 : anchor - 1
}

/**
 * Membangun bagan sistem gugur (Elimination) standar BWF / Badminton Tournament Planner:
 * - Penempatan Unggulan (Seed 1..16+) di posisi baku BWF
 * - Penempatan BYE otomatis melawan unggulan teratas & seimbang atas/bawah
 * - Pemisahan klub/PB (Club Separation) agar rekan satu klub tidak langsung bertemu di R1
 * - Penomoran match global berurutan (#1..#32, #33..#48, ..., #63)
 * - Urutan return dari Final -> Ronde 1 agar insert FK `next_match_id` aman
 */
export function buildBwfKnockoutMatches(
  categoryId: string,
  entries: DrawEntry[],
  options: KnockoutDrawOptions = {}
): TablesInsert<'matches'>[] {
  const n = entries.length
  if (n < 2) {
    throw new Error('Minimal dibutuhkan 2 peserta terverifikasi untuk membuat bagan.')
  }

  const minSize = nextPowerOfTwo(n)
  const requested = options.drawSize ?? minSize
  const isPow2 = requested >= 2 && (requested & (requested - 1)) === 0
  const bracketSize = isPow2 && requested >= minSize ? requested : minSize
  const totalRounds = Math.log2(bracketSize)
  const shuffleUnseeded = options.shuffleUnseeded ?? true
  const separateClubs = options.separateClubs ?? true

  // 1. Pisahkan seeded & unseeded
  const seededEntries = entries
    .filter((e) => typeof e.seed === 'number' && e.seed >= 1)
    .sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999))
  const maxAllowedSeeds = Math.floor(bracketSize / 2)
  const activeSeeds = seededEntries.slice(0, maxAllowedSeeds)
  const activeSeedIds = new Set(activeSeeds.map((e) => e.registrationId))
  const unseededEntries = entries.filter((e) => !activeSeedIds.has(e.registrationId))

  // Slot array: string = regId, null = BYE, undefined = belum terisi
  const slots: (string | null | undefined)[] = Array(bracketSize).fill(undefined)
  const clubAtSlot: (string | null)[] = Array(bracketSize).fill(null)
  const tiers = getBwfAnchorTiers(bracketSize)

  // 2. Tempatkan Seed sesuai tier BWF (Tier 0 = Seed 1, Tier 1 = Seed 2, Tier 2 = Seeds 3-4 acak, dst.)
  let seedCursor = 0
  for (let t = 0; t < tiers.length && seedCursor < activeSeeds.length; t++) {
    const tierSlots = t < 2 ? [...tiers[t]] : shuffleArray(tiers[t])
    for (const pos of tierSlots) {
      if (seedCursor >= activeSeeds.length) break
      const entry = activeSeeds[seedCursor++]
      slots[pos] = entry.registrationId
      clubAtSlot[pos] = entry.clubKey?.trim().toLowerCase() || null
    }
  }

  // 3. Tempatkan BYE standar BWF (di posisi lawan anchor unggulan secara seimbang)
  let byesLeft = bracketSize - n
  for (let t = 0; t < tiers.length && byesLeft > 0; t++) {
    const tier = tiers[t]
    if (byesLeft >= tier.length) {
      for (const anchor of tier) {
        const opp = byeOpponentSlot(anchor, bracketSize)
        if (slots[opp] === undefined) {
          slots[opp] = null
          byesLeft--
        }
      }
    } else {
      // Prioritaskan anchor yang berisi unggulan, seimbang antara paruh atas & paruh bawah
      const seededAnchors = tier.filter((a) => typeof slots[a] === 'string')
      const emptyAnchors = tier.filter((a) => slots[a] === undefined)

      const pickBalanced = (pool: number[]) => {
        const top = shuffleArray(pool.filter((p) => p < bracketSize / 2))
        const bottom = shuffleArray(pool.filter((p) => p >= bracketSize / 2))
        const ordered: number[] = []
        const maxLen = Math.max(top.length, bottom.length)
        for (let i = 0; i < maxLen; i++) {
          if (i < top.length) ordered.push(top[i])
          if (i < bottom.length) ordered.push(bottom[i])
        }
        return ordered
      }

      const candidates = [...pickBalanced(seededAnchors), ...pickBalanced(emptyAnchors)]
      for (const anchor of candidates) {
        if (byesLeft <= 0) break
        const opp = byeOpponentSlot(anchor, bracketSize)
        if (slots[opp] === undefined) {
          slots[opp] = null
          byesLeft--
        }
      }
    }
  }

  // Jika drawSize diperbesar manual sehingga byes > bracketSize/2, isi sisa BYE di slot kosong
  if (byesLeft > 0) {
    for (let i = 0; i < bracketSize && byesLeft > 0; i++) {
      if (slots[i] === undefined) {
        slots[i] = null
        byesLeft--
      }
    }
  }

  // 4. Tempatkan peserta non-unggulan dengan Club Separation
  const openSlots: number[] = []
  for (let i = 0; i < bracketSize; i++) {
    if (slots[i] === undefined) openSlots.push(i)
  }

  if (separateClubs) {
    // Kelompokkan berdasar klub (klub terbanyak ditempatkan terlebih dahulu)
    const byClub = new Map<string, DrawEntry[]>()
    for (const entry of unseededEntries) {
      const key = entry.clubKey?.trim().toLowerCase() || `__solo_${entry.registrationId}`
      const list = byClub.get(key) ?? []
      list.push(entry)
      byClub.set(key, list)
    }

    const orderedClubs = Array.from(byClub.entries()).sort((a, b) => b[1].length - a[1].length)
    const remainingOpen = new Set<number>(openSlots)
    const quarterSize = Math.max(2, bracketSize / 4)
    const halfSize = Math.max(2, bracketSize / 2)

    for (const [clubKey, clubList] of orderedClubs) {
      const members = shuffleUnseeded ? shuffleArray(clubList) : clubList
      const isRealClub = !clubKey.startsWith('__solo_')

      for (const member of members) {
        let bestSlot = -1
        let bestPenalty = Number.POSITIVE_INFINITY

        for (const s of remainingOpen) {
          let penalty = shuffleUnseeded ? Math.random() * 0.5 : 0

          if (isRealClub) {
            // Penalti berat jika lawan langsung di R1 satu klub
            const opp = s % 2 === 0 ? s + 1 : s - 1
            if (clubAtSlot[opp] === clubKey) penalty += 1000

            // Penalti sedang jika banyak rekan satu klub di quarter yang sama
            const qStart = Math.floor(s / quarterSize) * quarterSize
            let qCount = 0
            for (let k = qStart; k < qStart + quarterSize; k++) {
              if (clubAtSlot[k] === clubKey) qCount++
            }
            penalty += qCount * 15

            // Penalti ringan untuk menyeimbangkan paruh atas & bawah
            const hStart = Math.floor(s / halfSize) * halfSize
            let hCount = 0
            for (let k = hStart; k < hStart + halfSize; k++) {
              if (clubAtSlot[k] === clubKey) hCount++
            }
            penalty += hCount * 3
          }

          if (penalty < bestPenalty) {
            bestPenalty = penalty
            bestSlot = s
          }
        }

        if (bestSlot >= 0) {
          slots[bestSlot] = member.registrationId
          clubAtSlot[bestSlot] = isRealClub ? clubKey : null
          remainingOpen.delete(bestSlot)
        }
      }
    }
  } else {
    const ordered = shuffleUnseeded ? shuffleArray(unseededEntries) : unseededEntries
    ordered.forEach((entry, idx) => {
      const pos = openSlots[idx]
      if (pos !== undefined) {
        slots[pos] = entry.registrationId
      }
    })
  }

  // 5. Bangun kerangka match dari Ronde 1..Final dengan nomor match global #1..#(S-1)
  const idsByRound: string[][] = []
  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r)
    idsByRound.push(Array.from({ length: matchCount }, () => crypto.randomUUID()))
  }

  const matchesByRound: TablesInsert<'matches'>[][] = []
  let globalMatchNumber = 1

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
        match_number: globalMatchNumber++,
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

  // 6. Isi Ronde 1 dari slots[] dan otomatis majukan pemenang BYE ke Ronde 2
  const r1Count = matchesByRound[0].length
  for (let m = 0; m < r1Count; m++) {
    const row = matchesByRound[0][m]
    const p1 = slots[m * 2] ?? null
    const p2 = slots[m * 2 + 1] ?? null
    row.player_1_reg_id = p1
    row.player_2_reg_id = p2

    if ((p1 && !p2) || (!p1 && p2)) {
      const winner = p1 ?? p2
      row.is_bye = true
      row.status = 'finished'
      row.winner_reg_id = winner
      row.score = 'BYE'

      if (matchesByRound.length > 1 && winner) {
        const nextIdx = Math.floor(m / 2)
        if (m % 2 === 0) {
          matchesByRound[1][nextIdx].player_1_reg_id = winner
        } else {
          matchesByRound[1][nextIdx].player_2_reg_id = winner
        }
      }
    } else if (!p1 && !p2) {
      row.is_bye = true
      row.status = 'finished'
      row.score = 'BYE'
    }
  }

  // Kembalikan berurutan dari Final -> Ronde 1 agar insert FK `next_match_id` aman
  return matchesByRound.reverse().flat()
}

/**
 * Wrapper kompatibel untuk pemanggil lama (mis. lolos fase grup -> babak gugur).
 */
export function buildKnockoutMatches(
  categoryId: string,
  participantRegIds: string[]
): TablesInsert<'matches'>[] {
  return buildBwfKnockoutMatches(
    categoryId,
    participantRegIds.map((id) => ({
      registrationId: id,
      seed: null,
    })),
    { shuffleUnseeded: false, separateClubs: false }
  )
}

export type GeneratedGroupPlan = {
  groups: TablesInsert<'groups'>[]
  members: TablesInsert<'group_members'>[]
  matches: TablesInsert<'matches'>[]
}

/**
 * Membagi peserta ke grup/pool seimbang (dengan snake seeding bagi unggulan)
 * dan membuat jadwal round-robin tiap grup.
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

  // Distribusi snake agar unggulan tersebar merata di tiap grup
  participantRegIds.forEach((regId, idx) => {
    const wave = Math.floor(idx / groupCount)
    const offset = idx % groupCount
    const bucketIdx = wave % 2 === 0 ? offset : groupCount - 1 - offset
    buckets[bucketIdx].push(regId)
  })

  const members: TablesInsert<'group_members'>[] = []
  const matches: TablesInsert<'matches'>[] = []
  let globalMatchCounter = 1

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
            match_number: globalMatchCounter++,
            player_1_reg_id: p1,
            player_2_reg_id: p2,
            status: 'scheduled',
          })
        }
      }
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
