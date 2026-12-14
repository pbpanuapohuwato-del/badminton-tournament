'use client'

import type { CategoryType, MatchStatus, Tables } from '@/utils/database.types'
import { computeGroupStandings } from '@/utils/bracketEngine'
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
  const regName = (regId: string | null, fallback = 'TBD') => {
    if (!regId) return fallback
    const reg = registrationsById.get(regId)
    if (!reg) return fallback
    return registrationDisplayName(reg, category.type as CategoryType, athletesById)
  }

  const groupMatches = matches.filter((m) => m.stage === 'group')
  const knockoutMatches = matches.filter((m) => m.stage === 'knockout')

  const rounds = Array.from(new Set(knockoutMatches.map((m) => m.round_number))).sort(
    (a, b) => a - b
  )

  const renderMatchCard = (m: Tables<'matches'>) => {
    const status = (m.status ?? 'scheduled') as MatchStatus
    const p1Won = Boolean(m.winner_reg_id && m.winner_reg_id === m.player_1_reg_id)
    const p2Won = Boolean(m.winner_reg_id && m.winner_reg_id === m.player_2_reg_id)
    const bothAssigned = Boolean(m.player_1_reg_id && m.player_2_reg_id)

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
            <span className="truncate">{regName(m.player_1_reg_id)}</span>
            {p1Won && <span className="text-[10px] text-emerald-400">MENANG</span>}
          </div>

          <div
            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${
              p2Won
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200 font-semibold'
                : 'bg-slate-900/60 border-slate-700/70 text-slate-200'
            }`}
          >
            <span className="truncate">
              {m.is_bye ? 'BYE' : regName(m.player_2_reg_id)}
            </span>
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
            {onInputScore && bothAssigned && (
              <button
                type="button"
                onClick={() => onInputScore(m)}
                className="flex-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 transition"
              >
                {category.type === 'team' ? 'Kelola Beregu' : 'Input Skor'}
              </button>
            )}
          </div>
        )}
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
          <h2 className="text-lg font-bold text-white">Bagan Sistem Gugur</h2>
          <div className="flex gap-5 overflow-x-auto pb-4">
            {rounds.map((rNum) => {
              const roundMatches = knockoutMatches
                .filter((m) => m.round_number === rNum)
                .sort((a, b) => a.match_number - b.match_number)
              const title = roundMatches[0]?.round ?? `Ronde ${rNum}`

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
        </div>
      )}
    </div>
  )
}
