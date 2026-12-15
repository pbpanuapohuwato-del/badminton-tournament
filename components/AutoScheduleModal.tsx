'use client'

import { useMemo, useState } from 'react'
import type { CategoryType, Tables } from '@/utils/database.types'
import {
  buildAutoSchedulePlan,
  type PlannedScheduleAssignment,
  type ScheduleContext,
  type SchedulePolicy,
} from '@/utils/scheduleEngine'
import { registrationDisplayName } from '@/utils/tournamentHelpers'

export default function AutoScheduleModal({
  tournament,
  selectedCategory,
  tournamentCategoryIds,
  availableCourtLabels,
  defaultPolicy,
  ctx,
  busy,
  onClose,
  onApply,
}: {
  tournament?: Tables<'tournaments'>
  selectedCategory?: Tables<'categories'>
  tournamentCategoryIds: Set<string>
  availableCourtLabels: string[]
  defaultPolicy: SchedulePolicy
  ctx: ScheduleContext
  busy: boolean
  onClose: () => void
  onApply: (assignments: PlannedScheduleAssignment[], policy: SchedulePolicy) => void
}) {
  const defaultDate =
    tournament?.start_date || new Date().toISOString().slice(0, 10)

  const [scope, setScope] = useState<'tournament' | 'category'>('tournament')
  const [onlyReadyMatches, setOnlyReadyMatches] = useState(true)
  const [overwriteExisting, setOverwriteExisting] = useState(false)

  const [dateStr, setDateStr] = useState(defaultDate)
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('22:00')
  const [useBreak, setUseBreak] = useState(false)
  const [breakStart, setBreakStart] = useState('12:00')
  const [breakEnd, setBreakEnd] = useState('13:00')

  const [matchDuration, setMatchDuration] = useState(defaultPolicy.matchDurationMinutes)
  const [athleteRest, setAthleteRest] = useState(defaultPolicy.athleteRestMinutes)

  const initialCourts =
    availableCourtLabels.length > 0
      ? availableCourtLabels
      : ['Lapangan 1', 'Lapangan 2', 'Lapangan 3']
  const [allCourts, setAllCourts] = useState<string[]>(initialCourts)
  const [selectedCourts, setSelectedCourts] = useState<string[]>(initialCourts)
  const [newCourtInput, setNewCourtInput] = useState('')

  const targetMatches = useMemo(() => {
    return ctx.allMatches.filter((m) => {
      if (m.is_bye || m.status === 'finished' || m.status === 'ongoing') return false
      if (scope === 'category') {
        if (!selectedCategory || m.category_id !== selectedCategory.id) return false
      } else {
        if (!tournamentCategoryIds.has(m.category_id)) return false
      }
      if (onlyReadyMatches && (!m.player_1_reg_id || !m.player_2_reg_id)) return false
      return true
    })
  }, [ctx.allMatches, scope, selectedCategory, tournamentCategoryIds, onlyReadyMatches])

  const policy: SchedulePolicy = useMemo(
    () => ({
      matchDurationMinutes: Math.max(10, Math.min(180, matchDuration || 35)),
      athleteRestMinutes: Math.max(0, Math.min(180, athleteRest || 0)),
    }),
    [matchDuration, athleteRest]
  )

  const plan = useMemo(
    () =>
      buildAutoSchedulePlan(
        {
          dateStr,
          startTime,
          endTime,
          breakStart: useBreak ? breakStart : undefined,
          breakEnd: useBreak ? breakEnd : undefined,
          courts: selectedCourts,
          targetMatches,
          overwriteExisting,
          policy,
        },
        ctx
      ),
    [
      dateStr,
      startTime,
      endTime,
      useBreak,
      breakStart,
      breakEnd,
      selectedCourts,
      targetMatches,
      overwriteExisting,
      policy,
      ctx,
    ]
  )

  const toggleCourt = (court: string) => {
    setSelectedCourts((prev) =>
      prev.includes(court) ? prev.filter((c) => c !== court) : [...prev, court]
    )
  }

  const handleAddCourt = () => {
    const clean = newCourtInput.trim()
    if (!clean) return
    if (!allCourts.includes(clean)) {
      setAllCourts((prev) => [...prev, clean])
    }
    if (!selectedCourts.includes(clean)) {
      setSelectedCourts((prev) => [...prev, clean])
    }
    setNewCourtInput('')
  }

  const regLabel = (catId: string, regId: string | null) => {
    if (!regId) return 'TBD'
    const reg = ctx.registrationsById.get(regId)
    if (!reg) return 'TBD'
    const cat = ctx.categoriesById.get(catId)
    return registrationDisplayName(reg, cat?.type as CategoryType | undefined, ctx.athletesById)
  }

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
      <div className="bg-slate-800 rounded-2xl max-w-4xl w-full border border-slate-700 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-700 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
              🗓️ Smart Auto-Scheduler
            </p>
            <h2 className="text-lg font-bold text-white mt-0.5">
              Buat Jadwal Massal Otomatis Per Hari
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Menyusun jadwal otomatis sesuai rentang jam & durasi pertandingan dengan proteksi anti
              bentrok lapangan dan jeda istirahat atlet lintas kategori.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-600"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Pengaturan Utama */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
              <p className="text-xs font-bold text-indigo-300 uppercase">
                1. Tanggal, Rentang Waktu & Durasi
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-3 sm:col-span-1">
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Jam Mulai
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Jam Selesai
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Durasi / Pertandingan (menit)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={120}
                    value={matchDuration}
                    onChange={(e) => setMatchDuration(Number(e.target.value) || 35)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Jeda Istirahat Atlet (menit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={athleteRest}
                    onChange={(e) => setAthleteRest(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="pt-1 space-y-2">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useBreak}
                    onChange={(e) => setUseBreak(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  <span>Sisipkan jam istirahat / ISHOMA</span>
                </label>
                {useBreak && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-0.5">
                        Mulai Istirahat
                      </label>
                      <input
                        type="time"
                        value={breakStart}
                        onChange={(e) => setBreakStart(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-0.5">
                        Selesai Istirahat
                      </label>
                      <input
                        type="time"
                        value={breakEnd}
                        onChange={(e) => setBreakEnd(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
              <p className="text-xs font-bold text-indigo-300 uppercase">
                2. Lingkup & Lapangan Tersedia
              </p>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Lingkup Pertandingan
                </label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as 'tournament' | 'category')}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  <option value="tournament">
                    Semua Kategori di {tournament?.title ?? 'Turnamen Ini'} (Rekomendasi)
                  </option>
                  {selectedCategory && (
                    <option value="category">Hanya Kategori: {selectedCategory.name}</option>
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyReadyMatches}
                    onChange={(e) => setOnlyReadyMatches(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  <span>Hanya laga yang kedua pesertanya sudah terisi (siap tanding)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overwriteExisting}
                    onChange={(e) => setOverwriteExisting(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  <span>Susun ulang / timpa jadwal laga yang sudah terjadwal sebelumnya</span>
                </label>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="block text-[11px] font-medium text-slate-300">
                  Lapangan Aktif ({selectedCourts.length} dipilih)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {allCourts.map((c) => {
                    const active = selectedCourts.includes(c)
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleCourt(c)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-500'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {c}
                      </button>
                    )
                  })}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newCourtInput}
                    onChange={(e) => setNewCourtInput(e.target.value)}
                    placeholder="Tambah lapangan (mis. Lapangan 4)"
                    className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddCourt}
                    className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600"
                  >
                    + Tambah
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Kalkulator Kapasitas Harian */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-900/70 border border-slate-700 p-3 text-center">
              <p className="text-[11px] text-slate-400">Slot / Lapangan</p>
              <p className="text-lg font-extrabold text-white mt-0.5">{plan.slotsPerCourt} slot</p>
              <p className="text-[10px] text-slate-400">
                {startTime}–{endTime} @ {policy.matchDurationMinutes} mnt
              </p>
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-700 p-3 text-center">
              <p className="text-[11px] text-slate-400">Kapasitas Hari Ini</p>
              <p className="text-lg font-extrabold text-indigo-300 mt-0.5">
                {plan.totalCapacity} laga
              </p>
              <p className="text-[10px] text-slate-400">
                {plan.slotsPerCourt} slot × {selectedCourts.length} lapangan
              </p>
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-700 p-3 text-center">
              <p className="text-[11px] text-slate-400">Berhasil Dijadwalkan</p>
              <p className="text-lg font-extrabold text-emerald-400 mt-0.5">
                {plan.assignments.length} laga
              </p>
              <p className="text-[10px] text-slate-400">
                Jeda atlet min. {policy.athleteRestMinutes} mnt
              </p>
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-700 p-3 text-center">
              <p className="text-[11px] text-slate-400">Sisa Belum Terjadwal</p>
              <p
                className={`text-lg font-extrabold mt-0.5 ${
                  plan.unscheduledMatches.length > 0 ? 'text-amber-400' : 'text-slate-400'
                }`}
              >
                {plan.unscheduledMatches.length} laga
              </p>
              <p className="text-[10px] text-slate-400">
                {plan.unscheduledMatches.length > 0
                  ? 'Bisa dijadwalkan di hari berikutnya'
                  : 'Semua antrean tercakup'}
              </p>
            </div>
          </div>

          {/* Pratinjau Hasil Jadwal */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-white uppercase tracking-wide">
                Pratinjau Jadwal ({plan.assignments.length} Pertandingan pada {dateStr})
              </h3>
              {plan.assignments.length > 0 && (
                <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                  ✓ 0 Bentrok Lapangan • Proteksi Jeda {policy.athleteRestMinutes} Menit Aktif
                </span>
              )}
            </div>

            {plan.assignments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
                {plan.candidateCount === 0
                  ? 'Tidak ada laga antrean yang perlu dijadwalkan pada filter ini (semua sudah terjadwal atau belum punya peserta).'
                  : 'Belum ada slot waktu yang valid. Periksa jam mulai/selesai dan pilihan lapangan.'}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-700 overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="sticky top-0 bg-slate-900 border-b border-slate-700 text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Jam</th>
                      <th className="px-3 py-2">Lapangan</th>
                      <th className="px-3 py-2">Kategori & Babak</th>
                      <th className="px-3 py-2">Pertandingan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60">
                    {plan.assignments.map((a) => {
                      const cat = ctx.categoriesById.get(a.match.category_id)
                      return (
                        <tr key={a.matchId} className="hover:bg-slate-900/40">
                          <td className="px-3 py-2 font-mono font-bold text-indigo-300 whitespace-nowrap">
                            {a.clockLabel}
                          </td>
                          <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">
                            {a.courtName}
                          </td>
                          <td className="px-3 py-2 text-slate-300">
                            <span className="font-medium">{cat?.name ?? '-'}</span>
                            <span className="text-slate-400">
                              {' '}
                              • {a.match.round} #{a.match.match_number}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-200">
                            {regLabel(a.match.category_id, a.match.player_1_reg_id)}{' '}
                            <span className="text-slate-400">vs</span>{' '}
                            {regLabel(a.match.category_id, a.match.player_2_reg_id)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {plan.unscheduledMatches.length > 0 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-300">
                <strong>Catatan:</strong> Masih ada <strong>{plan.unscheduledMatches.length}</strong>{' '}
                laga tersisa (karena slot hari ini penuh atau atlet perlu jeda istirahat). Setelah
                menyimpan jadwal hari ini, Anda dapat langsung membuka menu ini lagi dan memilih
                tanggal hari berikutnya untuk menjadwalkan sisanya.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-700 bg-slate-900/60 flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-400 hidden sm:block">
            Atlet lintas kategori dijamin jeda min. {policy.athleteRestMinutes} menit setelah estimasi
            laga selesai ({policy.matchDurationMinutes} mnt).
          </p>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-lg bg-slate-700 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-300 hover:bg-slate-600 transition"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busy || plan.assignments.length === 0}
              onClick={() => onApply(plan.assignments, policy)}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-500 transition disabled:opacity-50"
            >
              {busy
                ? 'Menyimpan Jadwal...'
                : `✓ Terapkan & Simpan (${plan.assignments.length} Laga)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
