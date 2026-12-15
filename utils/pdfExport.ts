import { jsPDF } from 'jspdf'
import type { CategoryType, Tables } from '@/utils/database.types'
import {
  computeGroupStandings,
  knockoutRoundLabel,
  parseDrawSettings,
  shortRoundCode,
  type DrawSettings,
} from '@/utils/bracketEngine'
import {
  buildByeLabelsBySlot,
  computeTotalSeeds,
  formatBtpMatchMetaLine,
  formatScheduleTeamName,
  getSlotDisplayInfo,
} from '@/utils/drawDisplayHelpers'

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function formatDateRange(startIso?: string | null, endIso?: string | null): string {
  if (!startIso) return '-'
  const s = new Date(startIso)
  const e = endIso ? new Date(endIso) : s
  if (Number.isNaN(s.getTime())) return startIso

  const sd = String(s.getDate()).padStart(2, '0')
  const sm = MONTHS_SHORT[s.getMonth()]
  const sy = s.getFullYear()

  if (Number.isNaN(e.getTime()) || startIso === endIso) {
    return `${sd} ${sm} ${sy}`
  }

  const ed = String(e.getDate()).padStart(2, '0')
  const em = MONTHS_SHORT[e.getMonth()]
  const ey = e.getFullYear()

  if (sy === ey && sm === em) {
    return `${sd} - ${ed} ${em} ${ey}`
  }
  if (sy === ey) {
    return `${sd} ${sm} - ${ed} ${em} ${ey}`
  }
  return `${sd} ${sm} ${sy} - ${ed} ${em} ${ey}`
}

function formatPrintedTimestamp(d = new Date()): string {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`
}

function formatShortDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

function sanitizeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80)
}

async function loadLogoDataUrl(logoUrl?: string | null): Promise<string | null> {
  if (!logoUrl) return null
  try {
    const res = await fetch(logoUrl, { mode: 'cors' })
    if (!res.ok) return null
    const blob = await res.blob()
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/**
 * Memotong teks secara presisi agar tidak pernah melampaui lebar kolom (mm).
 */
function fitTextToWidth(doc: jsPDF, text: string, maxWidth: number): string {
  if (!text) return ''
  if (doc.getTextWidth(text) <= maxWidth) return text
  let trimmed = text
  while (trimmed.length > 1 && doc.getTextWidth(trimmed) > maxWidth) {
    trimmed = trimmed.slice(0, -1)
  }
  return trimmed
}

type DrawHeaderMeta = {
  tournamentTitle: string
  categoryTitle: string
  dateRange: string
  cityCountry: string
  website: string
  printedAt: string
  logoDataUrl: string | null
}

function drawPortraitHeader(doc: jsPDF, meta: DrawHeaderMeta) {
  const left = 12
  const right = 198

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(17)
  doc.text(fitTextToWidth(doc, meta.tournamentTitle, 155), left, 17)

  doc.setFontSize(10)
  doc.text(fitTextToWidth(doc, meta.categoryTitle.toUpperCase(), 155), left, 22.5)

  // Metadata kecil: Date, City/Country, Website
  doc.setFontSize(6)
  doc.setTextColor(71, 85, 105)
  doc.text('Date', left, 27)
  doc.text('City, Country', left + 40, 27)
  doc.text('Website', left + 82, 27)

  doc.setFontSize(8.2)
  doc.setTextColor(15, 23, 42)
  doc.text(fitTextToWidth(doc, meta.dateRange, 38), left, 30.8)
  doc.text(fitTextToWidth(doc, meta.cityCountry, 40), left + 40, 30.8)
  doc.text(fitTextToWidth(doc, meta.website, 68), left + 82, 30.8)

  if (meta.logoDataUrl) {
    try {
      doc.addImage(meta.logoDataUrl, 'PNG', right - 18, 10.5, 18, 18)
    } catch {
      // Abaikan jika logo gagal dirender
    }
  }

  doc.setDrawColor(15, 23, 42)
  doc.setLineWidth(0.45)
  doc.line(left, 32.5, right, 32.5)

  doc.setFontSize(7)
  doc.setTextColor(51, 65, 85)
  doc.text(`Printed: ${meta.printedAt}`, right, 36.2, { align: 'right' })
}

type SeedFooterEntry = {
  rankLabel: string
  lines: string[]
}

function drawPortraitFooter(
  doc: jsPDF,
  seededEntries: SeedFooterEntry[],
  drawSettings: DrawSettings
) {
  if (drawSettings.footer_type === 'none') return

  const left = 12
  const top = 247
  const height = 39
  const totalW = 186

  const col1W = 102 // # Seeded Players
  const col2W = 42 // # Alternates | Replacing
  const col3W = totalW - col1W - col2W // Draw date/time + Signature

  const col2X = left + col1W
  const col3X = col2X + col2W

  doc.setDrawColor(15, 23, 42)
  doc.setLineWidth(0.3)
  doc.rect(left, top, totalW, height)
  doc.line(col2X, top, col2X, top + height)
  doc.line(col3X, top, col3X, top + height)

  // Header Col 1
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.5)
  doc.setTextColor(15, 23, 42)
  doc.text('#  Seeded Players', left + 2, top + 3.8)

  // Daftar unggulan (2 kolom internal agar muat 8 atau 16 unggulan rapi seperti BTP)
  const displaySeeds = seededEntries.slice(0, 16)
  const half = Math.max(4, Math.ceil(displaySeeds.length / 2))
  const subColW = (col1W - 5) / 2
  const compact = displaySeeds.length > 8
  const rowStep = compact ? 4.1 : 8.2

  doc.setFontSize(compact ? 5.2 : 6)
  displaySeeds.forEach((entry, idx) => {
    const isRight = idx >= half
    const rowIdx = isRight ? idx - half : idx
    const baseX = left + 2 + (isRight ? subColW + 1.5 : 0)
    const baseY = top + 8 + rowIdx * rowStep

    doc.text(entry.rankLabel, baseX, baseY)
    const nameX = baseX + 6.8
    const availW = subColW - 7.5
    if (compact) {
      doc.text(fitTextToWidth(doc, entry.lines.join(' / '), availW), nameX, baseY)
    } else {
      doc.text(fitTextToWidth(doc, entry.lines[0] ?? '', availW), nameX, baseY)
      if (entry.lines[1]) {
        doc.text(fitTextToWidth(doc, entry.lines[1], availW), nameX, baseY + 3.1)
      }
    }
  })

  // Col 2: # Alternates | Replacing
  doc.setFontSize(6.5)
  doc.text('# Alternates', col2X + 2, top + 3.8)
  doc.text('Replacing', col2X + 24, top + 3.8)

  // Col 3: Draw date/time, Last Direct Acceptance, Player representatives, Signature
  const div1Y = top + 13
  const div2Y = top + 25
  doc.line(col3X, div1Y, left + totalW, div1Y)
  doc.line(col3X, div2Y, left + totalW, div2Y)

  doc.setFontSize(6.2)
  doc.text('Draw date/time:', col3X + 2, top + 3.8)
  if (drawSettings.draw_date) {
    const dd = new Date(drawSettings.draw_date)
    if (!Number.isNaN(dd.getTime())) {
      doc.text(formatPrintedTimestamp(dd).slice(0, 16), col3X + 2, top + 7.2)
    }
  }
  doc.text('Last Direct Acceptance', col3X + 2, top + 11.2)
  doc.text('Player representatives', col3X + 2, div1Y + 3.6)
  doc.text('Signature', col3X + 2, div2Y + 3.6)

  if (drawSettings.referee_signature) {
    doc.setFontSize(6.8)
    doc.text(
      fitTextToWidth(doc, drawSettings.referee_signature, col3W - 4),
      col3X + 2,
      top + height - 2
    )
  }
}

export type ExportDrawPdfParams = {
  tournament?: Tables<'tournaments'>
  category: Tables<'categories'>
  groups: Tables<'groups'>[]
  groupMembers: Tables<'group_members'>[]
  matches: Tables<'matches'>[]
  registrationsById: Map<string, Tables<'registrations'>>
  athletesById: Map<string, Tables<'athletes'>>
  logoUrl?: string | null
  appTitle?: string
}

/**
 * Menghasilkan PDF Draw (Bagan) format resmi Badminton Tournament Planner (A4 Portrait).
 * - Draw 64 -> 3 halaman persis seperti BTP (Slot 1-32, Slot 33-64, QF-SF-Final-Winner)
 * - Draw 32 -> 2 halaman (Slot 1-32 R1-QF, lalu QF-SF-Final-Winner)
 * - Draw <= 16 -> 1 halaman penuh
 * - Draw 128 -> 5 halaman (4 halaman R1-R4 @32 slot + 1 halaman R4-Winner)
 * - Juga mendukung ekspor Fase Grup / Pool (+ Knockout jika ada)
 */
export async function exportDrawToPdf(params: ExportDrawPdfParams): Promise<void> {
  const {
    tournament,
    category,
    groups,
    groupMembers,
    matches,
    registrationsById,
    athletesById,
    logoUrl,
  } = params

  const categoryType = category.type as CategoryType
  const drawSettings = parseDrawSettings(
    category.draw_settings,
    category.name,
    tournament?.location ?? 'Pohuwato, INA'
  )

  const categoryRegs: Tables<'registrations'>[] = []
  for (const r of registrationsById.values()) {
    if (r.category_id === category.id) categoryRegs.push(r)
  }
  const totalSeeds = computeTotalSeeds(categoryRegs, drawSettings.total_seeds)

  const seededEntries: SeedFooterEntry[] = categoryRegs
    .filter((r) => typeof r.seed === 'number' && r.seed >= 1)
    .sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999))
    .map((r) => {
      const info = getSlotDisplayInfo(r.id, categoryType, registrationsById, athletesById, totalSeeds)
      const cleanedLines = info.lines.map((l) => l.replace(/\s*\[\d+\/\d+\]$/, ''))
      return {
        rankLabel: `${r.seed}/${Math.max(totalSeeds, r.seed ?? 1)}`,
        lines: cleanedLines,
      }
    })

  const logoDataUrl = await loadLogoDataUrl(logoUrl)
  const printedAt = formatPrintedTimestamp()

  const headerMeta: DrawHeaderMeta = {
    tournamentTitle: tournament?.title ?? 'Badminton Tournament',
    categoryTitle: drawSettings.draw_name || category.name,
    dateRange: formatDateRange(tournament?.start_date, tournament?.end_date),
    cityCountry: drawSettings.city_country || tournament?.location || 'Pohuwato, INA',
    website: drawSettings.website || '',
    printedAt,
    logoDataUrl,
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  let hasStartedPage = false

  const startNewPage = () => {
    if (hasStartedPage) doc.addPage('a4', 'portrait')
    hasStartedPage = true
    drawPortraitHeader(doc, headerMeta)
  }

  // ===== 1. Render Fase Grup (jika ada) =====
  const groupMatches = matches.filter((m) => m.stage === 'group')
  if (groups.length > 0) {
    startNewPage()
    let cursorY = 44

    for (const grp of groups) {
      const memberRegIds = groupMembers
        .filter((gm) => gm.group_id === grp.id)
        .map((gm) => gm.registration_id)
      const matchesInGroup = groupMatches
        .filter((m) => m.group_id === grp.id)
        .sort((a, b) => a.match_number - b.match_number)
      const standings = computeGroupStandings(memberRegIds, matchesInGroup)

      const neededH = 14 + standings.length * 5.2 + matchesInGroup.length * 5 + 10
      if (cursorY + neededH > 276 && cursorY > 50) {
        startNewPage()
        cursorY = 44
      }

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.setTextColor(15, 23, 42)
      doc.text(grp.name, 12, cursorY)
      cursorY += 3

      // Tabel Klasemen Grup
      doc.setDrawColor(15, 23, 42)
      doc.setLineWidth(0.3)
      doc.line(12, cursorY, 198, cursorY)
      cursorY += 4
      doc.setFontSize(7.2)
      doc.text('#', 14, cursorY)
      doc.text('Peserta', 22, cursorY)
      doc.text('Klub / PB', 102, cursorY)
      doc.text('M', 146, cursorY, { align: 'center' })
      doc.text('W', 155, cursorY, { align: 'center' })
      doc.text('L', 164, cursorY, { align: 'center' })
      doc.text('Set', 176, cursorY, { align: 'center' })
      doc.text('Poin', 196, cursorY, { align: 'right' })
      cursorY += 1.8
      doc.line(12, cursorY, 198, cursorY)
      cursorY += 4

      doc.setFont('helvetica', 'normal')
      standings.forEach((row, idx) => {
        const info = getSlotDisplayInfo(
          row.registrationId,
          categoryType,
          registrationsById,
          athletesById,
          totalSeeds
        )
        doc.text(String(idx + 1), 14, cursorY)
        doc.text(fitTextToWidth(doc, info.lines.join(' & '), 78), 22, cursorY)
        doc.text(fitTextToWidth(doc, info.clubLines[0] ?? '', 38), 102, cursorY)
        doc.text(String(row.played), 146, cursorY, { align: 'center' })
        doc.text(String(row.won), 155, cursorY, { align: 'center' })
        doc.text(String(row.lost), 164, cursorY, { align: 'center' })
        doc.text(`${row.setsWon}-${row.setsLost}`, 176, cursorY, { align: 'center' })
        doc.text(`${row.pointsWon}-${row.pointsLost}`, 196, cursorY, { align: 'right' })
        cursorY += 4.8
      })

      cursorY += 2
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      doc.text('Pertandingan Grup:', 12, cursorY)
      cursorY += 4
      doc.setFont('helvetica', 'normal')
      matchesInGroup.forEach((m) => {
        if (cursorY > 278) {
          startNewPage()
          cursorY = 44
        }
        const p1 = formatScheduleTeamName(m.player_1_reg_id, categoryType, registrationsById, athletesById)
        const p2 = formatScheduleTeamName(m.player_2_reg_id, categoryType, registrationsById, athletesById)
        const meta = formatBtpMatchMetaLine(m)
        doc.text(fitTextToWidth(doc, meta, 46), 12, cursorY)
        doc.text(fitTextToWidth(doc, `${p1}  vs  ${p2}`, 136), 60, cursorY)
        cursorY += 4.6
      })

      cursorY += 6
    }
  }

  // ===== 2. Render Bagan Sistem Gugur (Knockout) =====
  const knockoutMatches = matches.filter((m) => m.stage === 'knockout')
  const rounds = Array.from(new Set(knockoutMatches.map((m) => m.round_number))).sort(
    (a, b) => a - b
  )
  const matchesByRound = new Map<number, Tables<'matches'>[]>()
  for (const r of rounds) {
    matchesByRound.set(
      r,
      knockoutMatches
        .filter((m) => m.round_number === r)
        .sort((a, b) => a.match_number - b.match_number)
    )
  }

  const totalRounds = rounds.length
  const r1Matches = matchesByRound.get(rounds[0] ?? 1) ?? []
  const bracketSize = r1Matches.length * 2

  if (totalRounds > 0 && r1Matches.length > 0) {
    const byeLabels = buildByeLabelsBySlot(r1Matches)
    const left = 12
    const right = 198
    const usableW = right - left // 186mm
    const headerTopY = 38.5
    const headerBotY = 43.2
    const bodyTopY = 44.5
    const bodyBotY = drawSettings.footer_type === 'seeding' ? 243.5 : 282
    const bodyH = bodyBotY - bodyTopY

    const showClub = drawSettings.columns.club
    const showMemberId = drawSettings.columns.member_id
    const showBirthDate = drawSettings.columns.birth_date

    const renderR1SectionPage = (
      slotStart: number,
      slotCount: number,
      columnsToShow: number // termasuk kolom Round 1 (mis. 4 untuk R1,R2,R3,QF; atau totalRounds+1 jika 1 halaman)
    ) => {
      startNewPage()

      const noW = 6
      const clubW = showClub ? 27 : 0
      const memberW = showMemberId ? 18 : 0
      const dobW = showBirthDate ? 15 : 0
      const leftMetaW = noW + clubW + memberW + dobW
      const bracketStartX = left + leftMetaW
      const colW = (usableW - leftMetaW) / columnsToShow

      // Bar Header Kolom
      doc.setDrawColor(15, 23, 42)
      doc.setLineWidth(0.35)
      doc.line(left, headerTopY, right, headerTopY)
      doc.line(left, headerBotY, right, headerBotY)

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(15, 23, 42)

      let hdrX = left + noW
      if (showClub) {
        doc.text('Club', hdrX + clubW / 2, headerBotY - 1.3, { align: 'center' })
        hdrX += clubW
      }
      if (showMemberId) {
        doc.text('ID', hdrX + memberW / 2, headerBotY - 1.3, { align: 'center' })
        hdrX += memberW
      }
      if (showBirthDate) {
        doc.text('DOB', hdrX + dobW / 2, headerBotY - 1.3, { align: 'center' })
      }

      for (let c = 0; c < columnsToShow; c++) {
        const title =
          c < totalRounds ? knockoutRoundLabel(c + 1, totalRounds) : 'Winner'
        doc.text(title, bracketStartX + c * colW + colW / 2, headerBotY - 1.3, {
          align: 'center',
        })
      }

      const slotH = Math.min(20, bodyH / slotCount)
      const lineY = (c: number, localIdx: number) =>
        bodyTopY + (localIdx * Math.pow(2, c) + (Math.pow(2, c) + 1) / 2) * slotH

      const isDouble = categoryType === 'double'
      const playerFontSize = slotCount >= 32 ? (isDouble ? 5.9 : 7.0) : isDouble ? 7.2 : 8.2
      const clubFontSize = slotCount >= 32 ? 5.5 : 6.5
      const metaFontSize = slotCount >= 32 ? 5.8 : 6.6
      const lineGap = slotCount >= 32 ? 2.35 : 3.0

      const matchStartIdx = slotStart / 2
      const matchCount = slotCount / 2

      doc.setDrawColor(30, 41, 59)
      doc.setLineWidth(0.22)

      // Kolom 0: Nomor Slot, Metadata Kiri, dan Round 1
      for (let localM = 0; localM < matchCount; localM++) {
        const globalM = matchStartIdx + localM
        const m = r1Matches[globalM]
        if (!m) continue

        const pair = [
          {
            localSlot: localM * 2,
            globalSlot: globalM * 2,
            regId: m.player_1_reg_id,
            byeLabel:
              m.is_bye && !m.player_1_reg_id
                ? byeLabels.get(globalM * 2) ?? 'Bye'
                : undefined,
          },
          {
            localSlot: localM * 2 + 1,
            globalSlot: globalM * 2 + 1,
            regId: m.player_2_reg_id,
            byeLabel:
              m.is_bye && !m.player_2_reg_id
                ? byeLabels.get(globalM * 2 + 1) ?? 'Bye'
                : undefined,
          },
        ]

        for (const item of pair) {
          const y = lineY(0, item.localSlot)
          const info = getSlotDisplayInfo(
            item.regId,
            categoryType,
            registrationsById,
            athletesById,
            totalSeeds,
            item.byeLabel
          )

          // Garis bawah tipis nomor & metadata
          doc.setLineWidth(0.18)
          doc.line(left, y, bracketStartX + colW, y)

          // Nomor slot (kanan-rata di kolom nomor)
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(6.2)
          doc.setTextColor(30, 41, 59)
          doc.text(String(item.globalSlot + 1), left + noW - 1, y - 0.8, { align: 'right' })

          // Metadata kiri: Club, Member ID, DOB
          let metaX = left + noW
          if (showClub) {
            doc.setFontSize(clubFontSize)
            if (isDouble && info.clubLines.length > 1) {
              doc.text(
                fitTextToWidth(doc, info.clubLines[0] ?? '', clubW - 1.5),
                metaX + clubW / 2,
                y - 0.9 - lineGap,
                { align: 'center' }
              )
              doc.text(
                fitTextToWidth(doc, info.clubLines[1] ?? '', clubW - 1.5),
                metaX + clubW / 2,
                y - 0.9,
                { align: 'center' }
              )
            } else {
              doc.text(
                fitTextToWidth(doc, info.clubLines[0] ?? '', clubW - 1.5),
                metaX + clubW / 2,
                y - 1.0,
                { align: 'center' }
              )
            }
            metaX += clubW
          }
          if (showMemberId) {
            doc.setFontSize(clubFontSize - 0.3)
            doc.text(
              fitTextToWidth(doc, info.memberIdLines[0] ?? '', memberW - 1),
              metaX + 0.8,
              y - 1.0
            )
            metaX += memberW
          }
          if (showBirthDate) {
            doc.setFontSize(clubFontSize - 0.3)
            doc.text(
              fitTextToWidth(doc, info.birthDateLines[0] ?? '', dobW - 1),
              metaX + 0.8,
              y - 1.0
            )
          }

          // Nama Pemain di Round 1
          doc.setFont('helvetica', info.isSeeded ? 'bold' : 'normal')
          doc.setFontSize(playerFontSize)
          doc.setTextColor(info.isBye ? 100 : 15, info.isBye ? 116 : 23, info.isBye ? 139 : 42)
          if (isDouble && info.lines.length > 1) {
            doc.text(
              fitTextToWidth(doc, info.lines[0] ?? '', colW - 2),
              bracketStartX + 1.2,
              y - 0.9 - lineGap
            )
            doc.text(
              fitTextToWidth(doc, info.lines[1] ?? '', colW - 2),
              bracketStartX + 1.2,
              y - 0.9
            )
          } else {
            doc.text(
              fitTextToWidth(doc, info.lines[0] ?? '', colW - 2),
              bracketStartX + 1.2,
              y - 1.0
            )
          }
        }

        // Garis vertikal kanan Round 1 (menghubungkan slot atas & bawah match)
        const topY = lineY(0, localM * 2)
        const botY = lineY(0, localM * 2 + 1)
        doc.setLineWidth(0.22)
        doc.line(bracketStartX + colW, topY, bracketStartX + colW, botY)
      }

      // Kolom 1 .. columnsToShow - 1 (Round 2 .. QF / Winner)
      for (let c = 1; c < columnsToShow; c++) {
        const prevRoundNum = rounds[c - 1]
        const prevAllMatches = matchesByRound.get(prevRoundNum) ?? []
        const localMatchCount = slotCount / Math.pow(2, c)
        const globalOffset = slotStart / Math.pow(2, c)
        const colX = bracketStartX + c * colW

        for (let localIdx = 0; localIdx < localMatchCount; localIdx++) {
          const m = prevAllMatches[globalOffset + localIdx]
          if (!m) continue
          const y = lineY(c, localIdx)

          // Garis horizontal
          doc.setDrawColor(30, 41, 59)
          doc.setLineWidth(0.22)
          doc.line(colX, y, colX + colW, y)

          // Nama pemenang di ATAS garis
          if (m.winner_reg_id) {
            const wInfo = getSlotDisplayInfo(
              m.winner_reg_id,
              categoryType,
              registrationsById,
              athletesById,
              totalSeeds
            )
            doc.setFont('helvetica', wInfo.isSeeded ? 'bold' : 'normal')
            doc.setFontSize(playerFontSize)
            doc.setTextColor(15, 23, 42)
            if (isDouble && wInfo.lines.length > 1) {
              doc.text(
                fitTextToWidth(doc, wInfo.lines[0] ?? '', colW - 2),
                colX + 1.2,
                y - 0.9 - lineGap
              )
              doc.text(
                fitTextToWidth(doc, wInfo.lines[1] ?? '', colW - 2),
                colX + 1.2,
                y - 0.9
              )
            } else {
              doc.text(fitTextToWidth(doc, wInfo.lines[0] ?? '', colW - 2), colX + 1.2, y - 1.0)
            }
          }

          // Info #MatchNum: Skor / Jadwal di BAWAH garis
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(metaFontSize)
          doc.setTextColor(30, 41, 59)
          const metaLine = formatBtpMatchMetaLine(m)
          doc.text(fitTextToWidth(doc, metaLine, colW - 2), colX + 1.2, y + 2.5)

          // Garis vertikal penghubung ke kolom berikutnya (jika bukan kolom terakhir di halaman ini)
          if (c < columnsToShow - 1 && localIdx % 2 === 0 && localIdx + 1 < localMatchCount) {
            const nextY = lineY(c, localIdx + 1)
            doc.setLineWidth(0.22)
            doc.line(colX + colW, y, colX + colW, nextY)
          }
        }
      }

      drawPortraitFooter(doc, seededEntries, drawSettings)
    }

    /**
     * Halaman lanjutan babak akhir (persis Halaman 3 pada Draw 64 BTP:
     * Quarterfinals -> Semifinals -> Final -> Winner, tanpa kolom Club)
     */
    const renderFinalsContinuationPage = (startRoundIdx: number) => {
      // startRoundIdx = index kolom awal di rounds[] (mis. 3 = Quarterfinals pada 64-draw)
      // Kolom pertama di halaman ini menampilkan pemenang dari ronde `rounds[startRoundIdx - 1]`
      startNewPage()

      const colCount = totalRounds - startRoundIdx + 1 // mis. QF, SF, Final, Winner = 4 kolom
      const colW = usableW / colCount

      doc.setDrawColor(15, 23, 42)
      doc.setLineWidth(0.35)
      doc.line(left, headerTopY, right, headerTopY)
      doc.line(left, headerBotY, right, headerBotY)

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.2)
      doc.setTextColor(15, 23, 42)
      for (let c = 0; c < colCount; c++) {
        const roundIdx = startRoundIdx + c
        const title =
          roundIdx < totalRounds ? knockoutRoundLabel(roundIdx + 1, totalRounds) : 'Winner'
        doc.text(title, left + c * colW + colW / 2, headerBotY - 1.3, { align: 'center' })
      }

      const firstColMatches = matchesByRound.get(rounds[startRoundIdx - 1]) ?? []
      const baseSlots = firstColMatches.length // mis. 8 untuk QF, 16 untuk R4 (128-draw)
      const slotH = bodyH / baseSlots
      const lineY = (c: number, i: number) =>
        bodyTopY + (i * Math.pow(2, c) + (Math.pow(2, c) + 1) / 2) * slotH

      const isDouble = categoryType === 'double'
      const playerFontSize = baseSlots >= 16 ? 6.4 : 7.4
      const metaFontSize = baseSlots >= 16 ? 6.0 : 6.8
      const lineGap = baseSlots >= 16 ? 2.6 : 3.2

      for (let c = 0; c < colCount; c++) {
        const prevRoundIdx = startRoundIdx - 1 + c
        const prevMatches = matchesByRound.get(rounds[prevRoundIdx]) ?? []
        const colX = left + c * colW

        prevMatches.forEach((m, idx) => {
          const y = lineY(c, idx)

          doc.setDrawColor(30, 41, 59)
          doc.setLineWidth(0.24)
          doc.line(colX, y, colX + colW, y)

          if (m.winner_reg_id) {
            const wInfo = getSlotDisplayInfo(
              m.winner_reg_id,
              categoryType,
              registrationsById,
              athletesById,
              totalSeeds
            )
            doc.setFont('helvetica', wInfo.isSeeded || c === colCount - 1 ? 'bold' : 'normal')
            doc.setFontSize(playerFontSize)
            doc.setTextColor(15, 23, 42)
            if (isDouble && wInfo.lines.length > 1) {
              doc.text(
                fitTextToWidth(doc, wInfo.lines[0] ?? '', colW - 2.5),
                colX + 1.5,
                y - 1.1 - lineGap
              )
              doc.text(
                fitTextToWidth(doc, wInfo.lines[1] ?? '', colW - 2.5),
                colX + 1.5,
                y - 1.1
              )
            } else {
              doc.text(
                fitTextToWidth(doc, wInfo.lines[0] ?? '', colW - 2.5),
                colX + 1.5,
                y - 1.2
              )
            }
          }

          doc.setFont('helvetica', 'normal')
          doc.setFontSize(metaFontSize)
          doc.setTextColor(30, 41, 59)
          const metaLine = formatBtpMatchMetaLine(m)
          doc.text(fitTextToWidth(doc, metaLine, colW - 2.5), colX + 1.5, y + 3.0)

          if (c < colCount - 1 && idx % 2 === 0 && idx + 1 < prevMatches.length) {
            const nextY = lineY(c, idx + 1)
            doc.setLineWidth(0.24)
            doc.line(colX + colW, y, colX + colW, nextY)
          }
        })
      }

      drawPortraitFooter(doc, seededEntries, drawSettings)
    }

    // Pilih strategi pagination persis standar BTP
    if (bracketSize <= 16) {
      renderR1SectionPage(0, bracketSize, totalRounds + 1)
    } else if (bracketSize === 32) {
      // Halaman 1: Slot 1..32 (Round 1, Round 2, Quarterfinals)
      renderR1SectionPage(0, 32, 3)
      // Halaman 2: Quarterfinals, Semifinals, Final, Winner
      renderFinalsContinuationPage(2)
    } else if (bracketSize === 64) {
      // Halaman 1: Slot 1..32 (Round 1, Round 2, Round 3, Quarterfinals)
      renderR1SectionPage(0, 32, 4)
      // Halaman 2: Slot 33..64 (Round 1, Round 2, Round 3, Quarterfinals)
      renderR1SectionPage(32, 32, 4)
      // Halaman 3: Quarterfinals, Semifinals, Final, Winner
      renderFinalsContinuationPage(3)
    } else {
      // Draw 128+: bagi per 32 slot (4 kolom: Round 1..Round 4), lalu halaman final lanjutan
      const pageCount = Math.ceil(bracketSize / 32)
      for (let p = 0; p < pageCount; p++) {
        renderR1SectionPage(p * 32, Math.min(32, bracketSize - p * 32), 4)
      }
      renderFinalsContinuationPage(3)
    }
  }

  if (!hasStartedPage) {
    startNewPage()
    doc.setFontSize(10)
    doc.text('Belum ada data bagan pertandingan untuk kategori ini.', 12, 55)
  }

  const fileName = `Draw-${sanitizeFileName(drawSettings.draw_name || category.name)}.pdf`
  doc.save(fileName)
}

export type ExportSchedulePdfParams = {
  tournament?: Tables<'tournaments'>
  categoriesById: Map<string, Tables<'categories'>>
  matches: Tables<'matches'>[]
  allCategoryMatchesByCatId: Map<string, Tables<'matches'>[]>
  registrationsById: Map<string, Tables<'registrations'>>
  athletesById: Map<string, Tables<'athletes'>>
  filterDateKey?: string // '' = semua tanggal, atau 'YYYY-MM-DD'
  includeUnscheduled?: boolean
  logoUrl?: string | null
  appTitle?: string
  website?: string
}

function localDateKey(iso: string): string {
  const d = new Date(iso)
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

/**
 * Menghasilkan PDF Jadwal Pertandingan (Order of Play) format resmi Badminton Tournament Planner
 * (A4 Landscape: Time | Event | Court | Location | Round | Team 1 (kanan) | Team 2 (kiri)).
 */
export async function exportScheduleToPdf(params: ExportSchedulePdfParams): Promise<{
  exportedCount: number
}> {
  const {
    tournament,
    categoriesById,
    matches,
    allCategoryMatchesByCatId,
    registrationsById,
    athletesById,
    filterDateKey = '',
    includeUnscheduled = false,
    logoUrl,
    appTitle = 'BADMINTON PLANNER - PBSI POHUWATO',
    website = '',
  } = params

  // Filter non-BYE matches
  const nonBye = matches.filter((m) => !m.is_bye)
  const filtered = nonBye.filter((m) => {
    if (!m.scheduled_time) return includeUnscheduled && !filterDateKey
    if (!filterDateKey) return true
    return localDateKey(m.scheduled_time) === filterDateKey
  })

  if (filtered.length === 0) {
    return { exportedCount: 0 }
  }

  // Hitung totalRounds per kategori untuk kode pendek R64 / R32 / R16 / QF / SF / Final
  const totalRoundsByCatId = new Map<string, number>()
  for (const [catId, catMatches] of allCategoryMatchesByCatId.entries()) {
    const koRounds = new Set(
      catMatches.filter((m) => m.stage === 'knockout').map((m) => m.round_number)
    )
    totalRoundsByCatId.set(catId, koRounds.size)
  }

  // Kelompokkan berdasarkan tanggal lokal (YYYY-MM-DD) atau 'UNSCHEDULED'
  const grouped = new Map<string, Tables<'matches'>[]>()
  for (const m of filtered) {
    const key = m.scheduled_time ? localDateKey(m.scheduled_time) : 'UNSCHEDULED'
    const list = grouped.get(key) ?? []
    list.push(m)
    grouped.set(key, list)
  }

  const orderedDateKeys = Array.from(grouped.keys()).sort((a, b) => {
    if (a === 'UNSCHEDULED') return 1
    if (b === 'UNSCHEDULED') return -1
    return a.localeCompare(b)
  })

  const logoDataUrl = await loadLogoDataUrl(logoUrl)
  const printedAt = formatPrintedTimestamp()

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const left = 12
  const right = 285
  const dateRange = formatDateRange(tournament?.start_date, tournament?.end_date)
  const cityCountry = tournament?.location || 'Pohuwato, INA'
  const locationColText = tournament?.location || '-'

  // Posisi kolom (total 273mm: 12..285)
  const colTimeX = 12
  const colEventX = 25
  const colEventW = 43
  const colCourtX = 69
  const colCourtW = 22
  const colLocX = 92
  const colLocW = 30
  const colRoundX = 123
  const colRoundW = 14
  const colTeam1RightX = 210
  const colTeam1W = 71
  const colTeam2X = 213
  const colTeam2W = 72

  let pageNumber = 0

  const renderPageHeaderAndTableHead = (subtitle: string) => {
    if (pageNumber > 0) doc.addPage('a4', 'landscape')
    pageNumber++

    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(16)
    doc.text(fitTextToWidth(doc, tournament?.title ?? 'Badminton Tournament', 220), left, 17)

    doc.setFontSize(10)
    doc.text(subtitle, left, 22.5)

    doc.setFontSize(6)
    doc.setTextColor(71, 85, 105)
    doc.text('Date', left, 27)
    doc.text('City, Country', left + 40, 27)
    doc.text('Website', left + 82, 27)

    doc.setFontSize(8.2)
    doc.setTextColor(15, 23, 42)
    doc.text(fitTextToWidth(doc, dateRange, 38), left, 30.8)
    doc.text(fitTextToWidth(doc, cityCountry, 40), left + 40, 30.8)
    doc.text(fitTextToWidth(doc, website, 100), left + 82, 30.8)

    if (logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, 'PNG', right - 19, 10.5, 19, 19)
      } catch {
        // Abaikan jika logo gagal dimuat
      }
    }

    // Garis header tabel
    doc.setDrawColor(15, 23, 42)
    doc.setLineWidth(0.5)
    doc.line(left, 33.5, right, 33.5)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(15, 23, 42)
    const headTextY = 38.2
    doc.text('Time', colTimeX, headTextY)
    doc.text('Event', colEventX, headTextY)
    doc.text('Court', colCourtX, headTextY)
    doc.text('Location', colLocX, headTextY)
    doc.text('Round', colRoundX, headTextY)
    doc.text('Team 1', colTeam1RightX, headTextY, { align: 'right' })
    doc.text('Team 2', colTeam2X, headTextY)

    doc.setLineWidth(0.35)
    doc.line(left, 39.8, right, 39.8)
  }

  const renderPageFooter = () => {
    const footerLineY = 191
    doc.setDrawColor(15, 23, 42)
    doc.setLineWidth(0.35)
    doc.line(left, footerLineY, right, footerLineY)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(15, 23, 42)
    doc.text('Persatuan Bulutangkis Seluruh Indonesia', left, footerLineY + 4)
    doc.text(`Page ${pageNumber}      ${printedAt}`, left, footerLineY + 8)

    if (website) {
      doc.text(fitTextToWidth(doc, website, 110), right, footerLineY + 4, { align: 'right' })
    }
    doc.text(fitTextToWidth(doc, appTitle, 110), right, footerLineY + 8, { align: 'right' })
  }

  for (const dateKey of orderedDateKeys) {
    const dayMatches = (grouped.get(dateKey) ?? []).sort((a, b) => {
      const ta = a.scheduled_time ? new Date(a.scheduled_time).getTime() : Number.MAX_SAFE_INTEGER
      const tb = b.scheduled_time ? new Date(b.scheduled_time).getTime() : Number.MAX_SAFE_INTEGER
      if (ta !== tb) return ta - tb
      const ca = (a.court_name ?? '').localeCompare(b.court_name ?? '', 'id', { numeric: true })
      if (ca !== 0) return ca
      return a.match_number - b.match_number
    })

    let subtitle = 'Jadwal Pertandingan (Belum Ada Jam)'
    if (dateKey !== 'UNSCHEDULED') {
      const [y, m, d] = dateKey.split('-').map(Number)
      const localDate = new Date(y, (m || 1) - 1, d || 1)
      subtitle = `Matches of ${DAYS_LONG[localDate.getDay()]} ${formatShortDate(localDate)}`
    }

    renderPageHeaderAndTableHead(subtitle)

    let cursorY = 44.5
    let prevTimeStr: string | null = null

    for (const m of dayMatches) {
      const timeStr = localTimeHHMM(m.scheduled_time)

      if (cursorY > 186) {
        renderPageFooter()
        renderPageHeaderAndTableHead(subtitle)
        cursorY = 44.5
        prevTimeStr = null
      }

      // Garis pemisah tipis saat jam berganti (persis gaya BTP Order of Play)
      if (prevTimeStr !== null && prevTimeStr !== timeStr) {
        doc.setDrawColor(148, 163, 184)
        doc.setLineWidth(0.2)
        doc.line(left, cursorY - 3.6, right, cursorY - 3.6)
      }
      prevTimeStr = timeStr

      const cat = categoriesById.get(m.category_id)
      const catType = (cat?.type ?? 'single') as CategoryType
      const eventName = cat?.name ?? '-'
      const courtStr = m.court_name?.trim() || '-'
      const totalRounds = totalRoundsByCatId.get(m.category_id) ?? 1
      const roundCode = shortRoundCode(m.round_number, totalRounds, m.stage, m.round)

      const team1 = formatScheduleTeamName(
        m.player_1_reg_id,
        catType,
        registrationsById,
        athletesById
      )
      const team2 = formatScheduleTeamName(
        m.player_2_reg_id,
        catType,
        registrationsById,
        athletesById
      )

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(15, 23, 42)

      doc.text(timeStr, colTimeX, cursorY)
      doc.text(fitTextToWidth(doc, eventName, colEventW), colEventX, cursorY)
      doc.text(fitTextToWidth(doc, courtStr, colCourtW), colCourtX, cursorY)
      doc.text(fitTextToWidth(doc, locationColText, colLocW), colLocX, cursorY)
      doc.text(fitTextToWidth(doc, roundCode, colRoundW), colRoundX, cursorY)
      doc.text(fitTextToWidth(doc, team1, colTeam1W), colTeam1RightX, cursorY, { align: 'right' })
      doc.text(fitTextToWidth(doc, team2, colTeam2W), colTeam2X, cursorY)

      cursorY += 5.1
    }

    renderPageFooter()
  }

  const suffix = filterDateKey ? `-${filterDateKey}` : ''
  const fileName = `Jadwal-${sanitizeFileName(tournament?.title ?? 'Turnamen')}${suffix}.pdf`
  doc.save(fileName)
  return { exportedCount: filtered.length }
}
