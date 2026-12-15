import type { CategoryType, Tables } from '@/utils/database.types'
import { getBwfAnchorTiers, parseScoreDetail } from '@/utils/bracketEngine'

export type SlotDisplayInfo = {
  lines: string[]
  clubLines: string[]
  memberIdLines: string[]
  birthDateLines: string[]
  seedBadge: string | null
  isSeeded: boolean
  isBye: boolean
  byeLabel?: string
}

export function computeTotalSeeds(
  categoryRegistrations: Iterable<Tables<'registrations'>>,
  configuredTotalSeeds = 0
): number {
  let count = 0
  let maxSeed = 0
  for (const r of categoryRegistrations) {
    if (typeof r.seed === 'number' && r.seed >= 1) {
      count++
      if (r.seed > maxSeed) maxSeed = r.seed
    }
  }
  return Math.max(configuredTotalSeeds, count, maxSeed)
}

export function buildByeLabelsBySlot(r1Matches: Tables<'matches'>[]): Map<number, string> {
  const bracketSize = r1Matches.length * 2
  const byeSlots = new Set<number>()
  r1Matches.forEach((m, idx) => {
    if (m.is_bye) {
      if (!m.player_1_reg_id) byeSlots.add(idx * 2)
      if (!m.player_2_reg_id) byeSlots.add(idx * 2 + 1)
    }
  })

  const labels = new Map<number, string>()
  if (byeSlots.size === 0) return labels

  const tiers = getBwfAnchorTiers(bracketSize)
  let counter = 1
  for (const tier of tiers) {
    for (const anchor of tier) {
      const opp = anchor < bracketSize / 2 ? anchor + 1 : anchor - 1
      if (byeSlots.has(opp) && !labels.has(opp)) {
        labels.set(opp, `Bye ${counter++}`)
      }
    }
  }
  for (const s of Array.from(byeSlots).sort((a, b) => a - b)) {
    if (!labels.has(s)) {
      labels.set(s, `Bye ${counter++}`)
    }
  }
  return labels
}

export function getSlotDisplayInfo(
  regId: string | null,
  categoryType: CategoryType,
  registrationsById: Map<string, Tables<'registrations'>>,
  athletesById: Map<string, Tables<'athletes'>>,
  totalSeeds: number,
  byeLabel?: string
): SlotDisplayInfo {
  if (!regId) {
    if (byeLabel) {
      return {
        lines: [byeLabel],
        clubLines: [''],
        memberIdLines: [''],
        birthDateLines: [''],
        seedBadge: null,
        isSeeded: false,
        isBye: true,
        byeLabel,
      }
    }
    return {
      lines: [''],
      clubLines: [''],
      memberIdLines: [''],
      birthDateLines: [''],
      seedBadge: null,
      isSeeded: false,
      isBye: false,
    }
  }

  const reg = registrationsById.get(regId)
  if (!reg) {
    return {
      lines: ['TBD'],
      clubLines: [''],
      memberIdLines: [''],
      birthDateLines: [''],
      seedBadge: null,
      isSeeded: false,
      isBye: false,
    }
  }

  const seedBadge =
    typeof reg.seed === 'number' && reg.seed >= 1
      ? `[${reg.seed}/${Math.max(totalSeeds, reg.seed)}]`
      : null
  const isSeeded = Boolean(seedBadge)

  if (categoryType === 'team') {
    const teamName = reg.team_name?.trim() || 'Regu Tanpa Nama'
    return {
      lines: [seedBadge ? `${teamName} ${seedBadge}` : teamName],
      clubLines: [reg.club_name?.trim() || teamName],
      memberIdLines: ['-'],
      birthDateLines: ['-'],
      seedBadge,
      isSeeded,
      isBye: false,
    }
  }

  const a1 = reg.athlete_1_id ? athletesById.get(reg.athlete_1_id) : undefined
  const a2 = reg.athlete_2_id ? athletesById.get(reg.athlete_2_id) : undefined

  if (categoryType === 'double') {
    const p1Name = a1?.full_name ?? 'Pemain 1'
    const p2Name = a2?.full_name ?? 'Pemain 2'
    const c1 = a1?.club_name?.trim() || reg.club_name?.trim() || ''
    const c2 = a2?.club_name?.trim() || reg.club_name?.trim() || c1
    const id1 = a1?.pbsi_id?.trim() || a1?.nik?.trim() || ''
    const id2 = a2?.pbsi_id?.trim() || a2?.nik?.trim() || ''
    const dob1 = a1?.birth_date ?? ''
    const dob2 = a2?.birth_date ?? ''

    return {
      lines: [seedBadge ? `${p1Name} ${seedBadge}` : p1Name, p2Name],
      clubLines: [c1, c2],
      memberIdLines: [id1, id2],
      birthDateLines: [dob1, dob2],
      seedBadge,
      isSeeded,
      isBye: false,
    }
  }

  const p1Name = a1?.full_name ?? 'Atlet'
  return {
    lines: [seedBadge ? `${p1Name} ${seedBadge}` : p1Name],
    clubLines: [a1?.club_name?.trim() || reg.club_name?.trim() || ''],
    memberIdLines: [a1?.pbsi_id?.trim() || a1?.nik?.trim() || ''],
    birthDateLines: [a1?.birth_date ?? ''],
    seedBadge,
    isSeeded,
    isBye: false,
  }
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function formatBtpMatchDateTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const day = SHORT_DAYS[d.getDay()]
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${day} ${dd}/${mm}/${yyyy} ${hh}:${min}`
}

export function formatBtpScore(match: Tables<'matches'>): string {
  if (match.is_bye) return ''
  const detail = parseScoreDetail(match.score_detail)
  if (detail.length > 0) {
    // Tampilkan skor dari perspektif pemenang (seperti BTP: 21-13 18-21 21-15)
    const p2Won = Boolean(match.winner_reg_id && match.winner_reg_id === match.player_2_reg_id)
    return detail
      .map((s) => (p2Won ? `${s.p2}-${s.p1}` : `${s.p1}-${s.p2}`))
      .join(' ')
  }
  if (match.score && match.score !== 'BYE') {
    return match.score.replace(/,\s*/g, ' ')
  }
  return ''
}

export function formatBtpMatchMetaLine(match: Tables<'matches'>): string {
  const prefix = `#${match.match_number}:`
  if (match.is_bye) return prefix
  const scoreStr = formatBtpScore(match)
  if (match.status === 'finished' && scoreStr) {
    return `${prefix} ${scoreStr}`
  }
  if (match.scheduled_time) {
    return `${prefix} ${formatBtpMatchDateTime(match.scheduled_time)}`
  }
  if (scoreStr) {
    return `${prefix} ${scoreStr}`
  }
  return prefix
}

export function formatScheduleTeamName(
  regId: string | null,
  categoryType: CategoryType,
  registrationsById: Map<string, Tables<'registrations'>>,
  athletesById: Map<string, Tables<'athletes'>>
): string {
  if (!regId) return 'TBD'
  const reg = registrationsById.get(regId)
  if (!reg) return 'TBD'
  if (categoryType === 'team') {
    return reg.team_name?.trim() || 'Regu Tanpa Nama'
  }
  const a1 = reg.athlete_1_id ? athletesById.get(reg.athlete_1_id) : undefined
  const a2 = reg.athlete_2_id ? athletesById.get(reg.athlete_2_id) : undefined
  if (categoryType === 'double' && a1 && a2) {
    return `${a1.full_name}+${a2.full_name}`
  }
  return a1?.full_name ?? 'TBD'
}
