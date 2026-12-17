'use client'

import { useMemo, useState } from 'react'
import type { CategoryType, MatchStatus, Tables } from '@/utils/database.types'
import {
  computeGroupStandings,
  knockoutRoundLabel,
  parseDrawSettings,
} from '@/utils/bracketEngine'
import {
  buildByeLabelsBySlot,
  computeTotalSeeds,
  formatBtpMatchMetaLine,
  getSlotDisplayInfo,
} from '@/utils/drawDisplayHelpers'
import { registrationDisplayName } from '@/utils/tournamentHelpers'

const MATCH_STATUS_LABEL: Record<MatchStatus, string> = {
  scheduled: 'Terjadwal',
  ongoing: 'Berlangsung',
  finished: 'Selesai',
}

const MATCH_STATUS_STYLE: Record<MatchStatus, string> = {
  scheduled: 'bg-slate-700 text-slate-300',
  ongoing: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
  finished: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
}

function formatDateTime(iso: string | null): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export default function BracketAndScheduleView({
  category,
  groups,
  groupMembers,
  matches,
  registrationsById,
  athletesById,
  onEditSchedule,
  onInputScore,
}: {
  category: Tables<'categories'>
  groups: Tables<'groups'>[]
  groupMembers: Tables<'group_members'>[]
  matches: Tables<'matches'>[]
  registrationsById: Map<string, Tables<'registrations'>>
  athletesById: Map<string, Tables<'athletes'>>
  onEditSchedule?: (match: Tables<'matches'>) => void
  onInputScore?: (match: Tables<'matches'>) => void
}) {
  const [viewMode, setViewMode] = useState<'tree' | 'cards'>('tree')
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const categoryType = category.type as CategoryType
  const drawSettings = useMemo(
    () => parseDrawSettings(category.draw_settings, category.name),
    [category.draw_settings, category.name]
  )

  const categoryRegistrations = useMemo(() => {
    const list: Tables<'registrations'>[] = []
    for (const r of registrationsById.values()) {
      if (r.category_id === category.id) list.push(r)
    }
    return list
  }, [registrationsById, category.id])

  const totalSeeds = useMemo(
    () => computeTotalSeeds(categoryRegistrations, drawSettings.total_seeds),
    [categoryRegistrations, drawSettings.total_seeds]
  )

  const regName = (regId: string | null, fallback = 'TBD') => {
    if (!regId) return fallback
    const reg = registrationsById.get(regId)
    if (!reg) return fallback
    return registrationDisplayName(reg, categoryType, athletesById)
  }

  const groupMatches = useMemo(
    () => matches.filter((m) => m.stage === 'group'),
    [matches]
  )
  const knockoutMatches = useMemo(
    () => matches.filter((m) => m.stage === 'knockout'),
    [matches]
  )

  const rounds = useMemo(
    () =>
      Array.from(new Set(knockoutMatches.map((m) => m.round_number))).sort((a, b) => a - b),
    [knockoutMatches]
  )

  const matchesByRound = useMemo(() => {
    const map = new Map<number, Tables<'matches'>[]>()
    for (const r of rounds) {
      map.set(
        r,
        knockoutMatches
          .filter((m) => m.round_number === r)
          .sort((a, b) => a.match_number - b.match_number)
      )
    }
    return map
  }, [rounds, knockoutMatches])

  const r1Matches = useMemo(() => matchesByRound.get(rounds[0] ?? 1) ?? [], [matchesByRound, rounds])
  const byeLabels = useMemo(() => buildByeLabelsBySlot(r1Matches), [r1Matches])
  const activeMatch = useMemo(
    () => (activeMatchId ? knockoutMatches.find((m) => m.id === activeMatchId) ?? null : null),
    [activeMatchId, knockoutMatches]
  )

  const normalizedSearch = searchQuery.trim().toLowerCase()

  const matchesSearch = (lines: string[], clubs: string[]): boolean => {
    if (!normalizedSearch) return false
    return (
      lines.some((l) => l.toLowerCase().includes(normalizedSearch)) ||
      clubs.some((c) => c.toLowerCase().includes(normalizedSearch))
    )
  }

  const renderMatchCard = (m: Tables<'matches'>) => {
    const status = (m.status ?? 'scheduled') as MatchStatus
    const p1Won = Boolean(m.winner_reg_id && m.winner_reg_id === m.player_1_reg_id)
    const p2Won = Boolean(m.winner_reg_id && m.winner_reg_id === m.player_2_reg_id)
    const bothAssigned = Boolean(m.player_1_reg_id && m.player_2_reg_id)
    const p1IsBye = m.is_bye && !m.player_1_reg_id
    const p2IsBye = m.is_bye && !m.player_2_reg_id

    return (
      <div
        key={m.id}
        className="bg-slate-800/90 border border-slate-700 rounded-xl p-3.5 space-y-2.5 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-400 font-medium">
            Match #{m.match_number}
            {m.court_name ? ` • ${m.court_name}` : ''}
          </span>
          <span className={`px-2 py-0.5 rounded-full font-medium ${MATCH_STATUS_STYLE[status]}`}>
            {m.is_bye ? 'BYE' : MATCH_STATUS_LABEL[status]}
          </span>
        </div>

        <div className="space-y-1.5 text-xs">
          <div
            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${
              p1Won
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200 font-semibold'
                : 'bg-slate-900/60 border-slate-700/70 text-slate-200'
            }`}
          >
            <span className="truncate">{p1IsBye ? 'BYE' : regName(m.player_1_reg_id)}</span>
            {p1Won && <span className="text-[10px] text-emerald-400">MENANG</span>}
          </div>

          <div
            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${
              p2Won
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200 font-semibold'
                : 'bg-slate-900/60 border-slate-700/70 text-slate-200'
            }`}
          >
            <span className="truncate">{p2IsBye ? 'BYE' : regName(m.player_2_reg_id)}</span>
            {p2Won && <span className="text-[10px] text-emerald-400">MENANG</span>}
          </div>
        </div>

        {(m.score || m.scheduled_time) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
            <span>{m.score && !m.is_bye ? `Skor: ${m.score}` : ''}</span>
            <span>{m.scheduled_time ? `🕒 ${formatDateTime(m.scheduled_time)}` : ''}</span>
          </div>
        )}

        {(onEditSchedule || onInputScore) && !m.is_bye && (
          <div className="flex gap-2 pt-2 border-t border-slate-700/70">
            {onEditSchedule && (
              <button
                type="button"
                onClick={() => onEditSchedule(m)}
                className="flex-1 rounded-lg bg-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-600 transition"
              >
                Atur Jadwal
              </button>
            )}
            {onInputScore && bothAssigned && (() => {
              const lockedByReferee = Boolean(m.referee_id) && m.status === 'ongoing'
              return (
                <button
                  type="button"
                  disabled={lockedByReferee}
                  onClick={() => onInputScore(m)}
                  title={
                    lockedByReferee
                      ? 'Perhitungan poin sedang dipimpin langsung oleh Wasit — tidak dapat diintervensi demi integritas pertandingan.'
                      : undefined
                  }
                  className={`flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    lockedByReferee
                      ? 'bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 cursor-not-allowed'
                      : 'bg-indigo-600 text-white hover:bg-indigo-500'
                  }`}
                >
                  {lockedByReferee
                    ? '🔒 Dipimpin Wasit'
                    : categoryType === 'team'
                      ? 'Kelola Beregu'
                      : 'Input Skor'}
                </button>
              )
            })()}
          </div>
        )}
      </div>
    )
  }

  // ===== Tampilan Bagan Pohon Interaktif ala Badminton Tournament Planner =====
  const renderBtpTree = () => {
    const totalRounds = rounds.length
    if (totalRounds === 0 || r1Matches.length === 0) return null

    const bracketSize = r1Matches.length * 2
    const slotH = categoryType === 'double' ? 48 : 34
    const totalHeight = bracketSize * slotH + 20

    const showClub = drawSettings.columns.club
    const showMemberId = drawSettings.columns.member_id
    const showBirthDate = drawSettings.columns.birth_date

    const colWidth = 220
    const noWidth = 34
    const clubWidth = showClub ? 148 : 0
    const memberIdWidth = showMemberId ? 105 : 0
    const dobWidth = showBirthDate ? 86 : 0
    const leftMetaWidth = noWidth + clubWidth + memberIdWidth + dobWidth

    // Y garis bawah untuk kolom c (0 = Round 1 slots, 1 = Round 2, ..., totalRounds = Winner)
    const lineY = (c: number, i: number) => (i * Math.pow(2, c) + (Math.pow(2, c) + 1) / 2) * slotH

    const roundColumnHeaders: string[] = []
    for (let c = 0; c < totalRounds; c++) {
      roundColumnHeaders.push(knockoutRoundLabel(c + 1, totalRounds))
    }
    roundColumnHeaders.push('Winner')

    const totalWidth = leftMetaWidth + roundColumnHeaders.length * colWidth

    return (
      <div className="space-y-3">
        {/* Bilah Aksi Match Terpilih (Admin) */}
        {activeMatch && (onEditSchedule || onInputScore) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/40 bg-indigo-950/30 dark:bg-indigo-950/60 px-4 py-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-bold text-indigo-700 dark:text-indigo-300">
                Match #{activeMatch.match_number} • {activeMatch.round}
                {activeMatch.court_name ? ` • ${activeMatch.court_name}` : ''}
              </p>
              <p className="text-slate-700 dark:text-slate-200 font-medium">
                {activeMatch.is_bye && !activeMatch.player_1_reg_id
                  ? 'BYE'
                  : regName(activeMatch.player_1_reg_id)}{' '}
                <span className="text-slate-400">vs</span>{' '}
                {activeMatch.is_bye && !activeMatch.player_2_reg_id
                  ? 'BYE'
                  : regName(activeMatch.player_2_reg_id)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onEditSchedule && !activeMatch.is_bye && (
                <button
                  type="button"
                  onClick={() => onEditSchedule(activeMatch)}
                  className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600 transition"
                >
                  🕒 Atur Jadwal / Wasit
                </button>
              )}
              {onInputScore &&
                !activeMatch.is_bye &&
                activeMatch.player_1_reg_id &&
                activeMatch.player_2_reg_id && (() => {
                  const lockedByReferee =
                    Boolean(activeMatch.referee_id) && activeMatch.status === 'ongoing'
                  return (
                    <button
                      type="button"
                      disabled={lockedByReferee}
                      onClick={() => onInputScore(activeMatch)}
                      title={
                        lockedByReferee
                          ? 'Perhitungan poin sedang dipimpin langsung oleh Wasit — tidak dapat diintervensi demi integritas pertandingan.'
                          : undefined
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        lockedByReferee
                          ? 'bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 cursor-not-allowed'
                          : 'bg-indigo-600 text-white hover:bg-indigo-500'
                      }`}
                    >
                      {lockedByReferee
                        ? '🔒 Dipimpin Wasit (Live)'
                        : `🏸 ${categoryType === 'team' ? 'Kelola Beregu' : 'Input Skor'}`}
                    </button>
                  )
                })()}
              <button
                type="button"
                onClick={() => setActiveMatchId(null)}
                className="rounded-lg border border-slate-400/40 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-700 transition"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {/* Kanvas Bagan Bergaya Badminton Tournament Planner */}
        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm overflow-x-auto">
          <div style={{ width: `${totalWidth}px` }} className="relative select-none">
            {/* Sticky Header Kolom */}
            <div className="sticky top-0 z-20 flex items-center bg-slate-100 dark:bg-slate-800 border-b-2 border-slate-300 dark:border-slate-600 text-[11px] font-bold text-slate-800 dark:text-slate-200">
              <div
                style={{ width: `${noWidth}px` }}
                className="px-1.5 py-2 text-center border-r border-slate-200 dark:border-slate-700 shrink-0"
              >
                #
              </div>
              {showClub && (
                <div
                  style={{ width: `${clubWidth}px` }}
                  className="px-2 py-2 border-r border-slate-200 dark:border-slate-700 shrink-0"
                >
                  Club
                </div>
              )}
              {showMemberId && (
                <div
                  style={{ width: `${memberIdWidth}px` }}
                  className="px-2 py-2 border-r border-slate-200 dark:border-slate-700 shrink-0"
                >
                  Member ID
                </div>
              )}
              {showBirthDate && (
                <div
                  style={{ width: `${dobWidth}px` }}
                  className="px-2 py-2 border-r border-slate-200 dark:border-slate-700 shrink-0"
                >
                  DOB
                </div>
              )}
              {roundColumnHeaders.map((title) => (
                <div
                  key={title}
                  style={{ width: `${colWidth}px` }}
                  className="px-2.5 py-2 text-left shrink-0"
                >
                  {title}
                </div>
              ))}
            </div>

            {/* Area Tree Bracket */}
            <div
              style={{ height: `${totalHeight}px`, width: `${totalWidth}px` }}
              className="relative"
            >
              {/* Kolom Kiri (Slot Number + Club + Member ID + DOB) & Kolom Round 1 */}
              {r1Matches.map((m, matchIdx) => {
                const pair = [
                  {
                    slotIdx: matchIdx * 2,
                    regId: m.player_1_reg_id,
                    byeLabel: m.is_bye && !m.player_1_reg_id ? byeLabels.get(matchIdx * 2) ?? 'Bye' : undefined,
                  },
                  {
                    slotIdx: matchIdx * 2 + 1,
                    regId: m.player_2_reg_id,
                    byeLabel: m.is_bye && !m.player_2_reg_id ? byeLabels.get(matchIdx * 2 + 1) ?? 'Bye' : undefined,
                  },
                ]

                const topY = lineY(0, matchIdx * 2)
                const botY = lineY(0, matchIdx * 2 + 1)
                const isSelected = activeMatchId === m.id

                return (
                  <div key={m.id}>
                    {pair.map(({ slotIdx, regId, byeLabel }) => {
                      const info = getSlotDisplayInfo(
                        regId,
                        categoryType,
                        registrationsById,
                        athletesById,
                        totalSeeds,
                        byeLabel
                      )
                      const isMatchSearch = matchesSearch(info.lines, info.clubLines)
                      const topPx = slotIdx * slotH
                      const yLine = lineY(0, slotIdx)

                      return (
                        <div key={slotIdx}>
                          {/* Baris Metadata Kiri (No + Club + ID + DOB) */}
                          <div
                            style={{
                              top: `${topPx}px`,
                              left: 0,
                              width: `${leftMetaWidth}px`,
                              height: `${slotH}px`,
                            }}
                            className={`absolute flex items-end pb-1 border-b border-slate-200 dark:border-slate-800 text-[11px] leading-tight ${
                              isMatchSearch
                                ? 'bg-amber-200/70 dark:bg-amber-500/25'
                                : isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/40'
                                  : ''
                            }`}
                          >
                            <div
                              style={{ width: `${noWidth}px` }}
                              className="px-1.5 text-right text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0"
                            >
                              {slotIdx + 1}
                            </div>
                            {showClub && (
                              <div
                                style={{ width: `${clubWidth}px` }}
                                className="px-2 text-[10.5px] text-slate-600 dark:text-slate-400 shrink-0 overflow-hidden"
                              >
                                {info.clubLines.map((c, idx) => (
                                  <div key={idx} className="truncate">
                                    {c || '\u00A0'}
                                  </div>
                                ))}
                              </div>
                            )}
                            {showMemberId && (
                              <div
                                style={{ width: `${memberIdWidth}px` }}
                                className="px-2 text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0 overflow-hidden"
                              >
                                {info.memberIdLines.map((val, idx) => (
                                  <div key={idx} className="truncate">
                                    {val || '\u00A0'}
                                  </div>
                                ))}
                              </div>
                            )}
                            {showBirthDate && (
                              <div
                                style={{ width: `${dobWidth}px` }}
                                className="px-2 text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0 overflow-hidden"
                              >
                                {info.birthDateLines.map((val, idx) => (
                                  <div key={idx} className="truncate">
                                    {val || '\u00A0'}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Slot Peserta Round 1 + Garis Horizontal Bawah */}
                          <div
                            onClick={() => !m.is_bye && setActiveMatchId(m.id)}
                            style={{
                              top: `${topPx}px`,
                              left: `${leftMetaWidth}px`,
                              width: `${colWidth}px`,
                              height: `${slotH}px`,
                            }}
                            className={`absolute flex flex-col justify-end px-2.5 pb-1 text-[11.5px] leading-tight transition ${
                              !m.is_bye && (onEditSchedule || onInputScore)
                                ? 'cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/40'
                                : ''
                            } ${
                              isMatchSearch
                                ? 'bg-amber-200/70 dark:bg-amber-500/25'
                                : isSelected
                                  ? 'bg-blue-100/70 dark:bg-blue-900/40'
                                  : ''
                            }`}
                          >
                            {info.lines.map((line, idx) => (
                              <div
                                key={idx}
                                className={`truncate ${
                                  info.isBye
                                    ? 'italic text-slate-400 dark:text-slate-500'
                                    : info.isSeeded
                                      ? 'font-bold text-slate-900 dark:text-white'
                                      : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {line}
                              </div>
                            ))}
                          </div>

                          {/* Garis Horizontal Slot Round 1 */}
                          <div
                            style={{
                              top: `${yLine}px`,
                              left: `${leftMetaWidth}px`,
                              width: `${colWidth}px`,
                            }}
                            className="absolute border-t border-slate-400 dark:border-slate-500 pointer-events-none"
                          />
                        </div>
                      )
                    })}

                    {/* Garis Vertikal Penghubung Match Round 1 -> Round 2 */}
                    <div
                      style={{
                        top: `${topY}px`,
                        left: `${leftMetaWidth + colWidth}px`,
                        height: `${botY - topY}px`,
                      }}
                      className="absolute border-r border-slate-400 dark:border-slate-500 pointer-events-none"
                    />
                  </div>
                )
              })}

              {/* Kolom Round 2 .. Final .. Winner (c = 1 .. totalRounds) */}
              {Array.from({ length: totalRounds }, (_, idx) => idx + 1).map((colIdx) => {
                // Setiap item di kolom colIdx adalah hasil dari match di ronde `rounds[colIdx - 1]`
                const prevRoundNum = rounds[colIdx - 1]
                const prevMatches = matchesByRound.get(prevRoundNum) ?? []
                const colLeft = leftMetaWidth + colIdx * colWidth
                const isWinnerCol = colIdx === totalRounds

                return (
                  <div key={colIdx}>
                    {prevMatches.map((m, mIdx) => {
                      const y = lineY(colIdx, mIdx)
                      const winnerInfo = m.winner_reg_id
                        ? getSlotDisplayInfo(
                            m.winner_reg_id,
                            categoryType,
                            registrationsById,
                            athletesById,
                            totalSeeds
                          )
                        : null
                      const metaText = formatBtpMatchMetaLine(m)
                      const isSelected = activeMatchId === m.id
                      const isWinnerMatchSearch = winnerInfo
                        ? matchesSearch(winnerInfo.lines, winnerInfo.clubLines)
                        : false

                      // Garis vertikal untuk pasangan match di kolom ini (kecuali kolom Winner)
                      const showVerticalConnector = !isWinnerCol && mIdx % 2 === 0 && mIdx + 1 < prevMatches.length
                      const nextBotY = showVerticalConnector ? lineY(colIdx, mIdx + 1) : y

                      return (
                        <div key={m.id}>
                          {/* Area Pemenang di ATAS Garis */}
                          <div
                            onClick={() => !m.is_bye && setActiveMatchId(m.id)}
                            style={{
                              top: `${y - (categoryType === 'double' ? 36 : 22)}px`,
                              left: `${colLeft}px`,
                              width: `${colWidth}px`,
                              height: `${categoryType === 'double' ? 35 : 21}px`,
                            }}
                            className={`absolute flex flex-col justify-end px-2.5 pb-0.5 text-[11.5px] leading-tight transition ${
                              !m.is_bye && (onEditSchedule || onInputScore)
                                ? 'cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/40'
                                : ''
                            } ${
                              isWinnerMatchSearch
                                ? 'bg-amber-200/70 dark:bg-amber-500/25 rounded-t'
                                : isSelected
                                  ? 'bg-blue-100/70 dark:bg-blue-900/40 rounded-t'
                                  : isWinnerCol && winnerInfo
                                    ? 'bg-emerald-50/80 dark:bg-emerald-950/40 rounded-t'
                                    : ''
                            }`}
                          >
                            {winnerInfo &&
                              winnerInfo.lines.map((line, lIdx) => (
                                <div
                                  key={lIdx}
                                  className={`truncate ${
                                    isWinnerCol
                                      ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                      : winnerInfo.isSeeded
                                        ? 'font-bold text-slate-900 dark:text-white'
                                        : 'text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  {isWinnerCol && lIdx === 0 ? `🏆 ${line}` : line}
                                </div>
                              ))}
                          </div>

                          {/* Garis Horizontal Slot Kolom ini */}
                          <div
                            style={{
                              top: `${y}px`,
                              left: `${colLeft}px`,
                              width: `${colWidth}px`,
                            }}
                            className="absolute border-t border-slate-400 dark:border-slate-500 pointer-events-none"
                          />

                          {/* Info Match (#Nomor: Skor / Jadwal) di BAWAH Garis */}
                          <button
                            type="button"
                            disabled={m.is_bye}
                            onClick={() => !m.is_bye && setActiveMatchId(m.id)}
                            style={{
                              top: `${y + 2}px`,
                              left: `${colLeft}px`,
                              width: `${colWidth}px`,
                            }}
                            className={`absolute px-2.5 py-0.5 text-left text-[10.5px] leading-tight truncate transition ${
                              m.is_bye
                                ? 'text-slate-400 dark:text-slate-500 cursor-default'
                                : isSelected
                                  ? 'bg-blue-600 text-white font-semibold rounded-b'
                                  : m.status === 'ongoing'
                                    ? 'text-amber-600 dark:text-amber-400 font-bold hover:underline'
                                    : 'text-blue-700 dark:text-sky-400 hover:underline'
                            }`}
                            title={
                              m.is_bye
                                ? `Match #${m.match_number} (BYE)`
                                : `${metaText}${m.court_name ? ` • ${m.court_name}` : ''}`
                            }
                          >
                            {metaText}
                            {!m.is_bye && m.court_name && m.status !== 'finished'
                              ? ` • ${m.court_name}`
                              : ''}
                          </button>

                          {/* Garis Vertikal Penghubung ke Kolom Berikutnya */}
                          {showVerticalConnector && (
                            <div
                              style={{
                                top: `${y}px`,
                                left: `${colLeft + colWidth}px`,
                                height: `${nextBotY - y}px`,
                              }}
                              className="absolute border-r border-slate-400 dark:border-slate-500 pointer-events-none"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {groups.length > 0 && (
        <div className="space-y-6">
          <h2 className="text-lg font-bold text-white">Fase Grup / Pool</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {groups.map((grp) => {
              const memberRegIds = groupMembers
                .filter((gm) => gm.group_id === grp.id)
                .map((gm) => gm.registration_id)
              const matchesInGroup = groupMatches
                .filter((m) => m.group_id === grp.id)
                .sort((a, b) => a.match_number - b.match_number)
              const standings = computeGroupStandings(memberRegIds, matchesInGroup)

              return (
                <div
                  key={grp.id}
                  className="bg-slate-800/70 border border-slate-700 rounded-xl p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-indigo-300">{grp.name}</h3>
                    <span className="text-xs text-slate-400">
                      {memberRegIds.length} peserta • {matchesInGroup.length} laga
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-700 text-slate-400">
                          <th className="py-1.5 pr-2">#</th>
                          <th className="py-1.5 pr-2">Peserta</th>
                          <th className="py-1.5 px-1.5 text-center">M</th>
                          <th className="py-1.5 px-1.5 text-center">W</th>
                          <th className="py-1.5 px-1.5 text-center">L</th>
                          <th className="py-1.5 px-1.5 text-center">Set</th>
                          <th className="py-1.5 pl-1.5 text-right">Poin</th>
                        </tr>
                      </thead>
                      <tbody>
                        {standings.map((row, idx) => {
                          const isQualifier =
                            category.format === 'group_knockout' &&
                            idx < category.advance_per_group
                          return (
                            <tr
                              key={row.registrationId}
                              className="border-b border-slate-700/50 last:border-0"
                            >
                              <td className="py-2 pr-2 font-semibold text-slate-300">
                                {idx + 1}
                                {isQualifier && (
                                  <span className="ml-1 text-[10px] text-emerald-400">★</span>
                                )}
                              </td>
                              <td className="py-2 pr-2 font-medium text-white truncate max-w-[160px]">
                                {regName(row.registrationId)}
                              </td>
                              <td className="py-2 px-1.5 text-center text-slate-300">
                                {row.played}
                              </td>
                              <td className="py-2 px-1.5 text-center text-emerald-400 font-semibold">
                                {row.won}
                              </td>
                              <td className="py-2 px-1.5 text-center text-slate-400">
                                {row.lost}
                              </td>
                              <td className="py-2 px-1.5 text-center text-slate-300">
                                {row.setsWon}-{row.setsLost}
                              </td>
                              <td className="py-2 pl-1.5 text-right text-slate-300">
                                {row.pointsWon}-{row.pointsLost}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-2.5 pt-2">
                    <p className="text-xs font-semibold text-slate-400">Jadwal Pertandingan</p>
                    <div className="grid grid-cols-1 gap-2.5">
                      {matchesInGroup.map((m) => renderMatchCard(m))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {knockoutMatches.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">
                {drawSettings.draw_name || category.name}
              </h2>
              <p className="text-xs text-slate-400">
                {onEditSchedule || onInputScore
                  ? 'Klik nama pemain atau nomor match (#1, #2, dst.) pada bagan untuk atur jadwal, wasit, atau input skor.'
                  : 'Bagan pertandingan sistem gugur (geser ke kanan untuk melihat babak lanjutan).'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {viewMode === 'tree' && (
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari pemain / PB di bagan..."
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white w-52 focus:border-indigo-500 focus:outline-none"
                />
              )}

              <div className="flex rounded-lg bg-slate-800 border border-slate-700 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('tree')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition ${
                    viewMode === 'tree'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Bagan Pohon (BTP)
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition ${
                    viewMode === 'cards'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Daftar Kartu
                </button>
              </div>
            </div>
          </div>

          {viewMode === 'tree' ? (
            renderBtpTree()
          ) : (
            <div className="flex gap-5 overflow-x-auto pb-4">
              {rounds.map((rNum) => {
                const roundMatches = matchesByRound.get(rNum) ?? []
                const title = roundMatches[0]?.round ?? `Round ${rNum}`

                return (
                  <div key={rNum} className="min-w-[270px] flex-shrink-0 space-y-3">
                    <div className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-center">
                      <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                        {title}
                      </span>
                    </div>
                    <div className="space-y-3">{roundMatches.map((m) => renderMatchCard(m))}</div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
