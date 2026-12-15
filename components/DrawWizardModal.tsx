'use client'

import { useMemo, useState } from 'react'
import type { Tables, TournamentFormat } from '@/utils/database.types'
import {
  nextPowerOfTwo,
  parseDrawSettings,
  type DrawSettings,
} from '@/utils/bracketEngine'
import { registrationDisplayName } from '@/utils/tournamentHelpers'

export type DrawWizardResult = {
  format: TournamentFormat
  drawSize: number
  groupSize: number
  advancePerGroup: number
  shuffleUnseeded: boolean
  separateClubs: boolean
  seedAssignments: Record<string, number> // registrationId -> seed (1..N)
  drawSettings: DrawSettings
}

const FORMAT_INFO: Record<
  TournamentFormat,
  { title: string; subtitle: string; description: string }
> = {
  knockout: {
    title: 'Elimination (Sistem Gugur)',
    subtitle: 'Knock-out Bracket standar BWF / PBSI',
    description:
      'Sistem gugur langsung dengan penempatan unggulan (seeding), distribusi BYE otomatis di paruh atas & bawah, serta pemisahan pemain satu klub di babak awal.',
  },
  group_knockout: {
    title: 'Group / Pool + Elimination',
    subtitle: 'Fase Grup dilanjutkan Babak Gugur',
    description:
      'Peserta dibagi ke beberapa grup/pool dengan sistem setengah kompetisi, kemudian juara & runner-up grup melaju ke bagan sistem gugur.',
  },
  round_robin: {
    title: 'Round Robin (Fase Grup Penuh)',
    subtitle: 'Semua peserta saling bertemu dalam grup',
    description:
      'Seluruh peserta dalam satu grup/pool bertanding satu sama lain dan peringkat ditentukan berdasarkan kemenangan, selisih set, dan poin.',
  },
}

function getParticipantClub(
  reg: Tables<'registrations'>,
  athletesById: Map<string, Tables<'athletes'>>
): string {
  if (reg.club_name?.trim()) return reg.club_name.trim()
  const a1 = reg.athlete_1_id ? athletesById.get(reg.athlete_1_id) : undefined
  if (a1?.club_name?.trim()) return a1.club_name.trim()
  const a2 = reg.athlete_2_id ? athletesById.get(reg.athlete_2_id) : undefined
  if (a2?.club_name?.trim()) return a2.club_name.trim()
  return ''
}

export default function DrawWizardModal({
  category,
  tournament,
  participants,
  athletesById,
  hasExistingMatches,
  busy,
  onClose,
  onConfirm,
}: {
  category: Tables<'categories'>
  tournament?: Tables<'tournaments'>
  participants: Tables<'registrations'>[]
  athletesById: Map<string, Tables<'athletes'>>
  hasExistingMatches: boolean
  busy: boolean
  onClose: () => void
  onConfirm: (result: DrawWizardResult) => void
}) {
  const existingSettings = useMemo(
    () =>
      parseDrawSettings(
        category.draw_settings,
        category.name,
        tournament?.location ?? 'Pohuwato, INA'
      ),
    [category.draw_settings, category.name, tournament?.location]
  )

  const minDrawSize = nextPowerOfTwo(Math.max(2, participants.length))
  const availableDrawSizes = useMemo(() => {
    const sizes = [4, 8, 16, 32, 64, 128]
    const filtered = sizes.filter((s) => s >= minDrawSize && s <= Math.max(minDrawSize * 2, 128))
    if (!filtered.includes(minDrawSize)) filtered.unshift(minDrawSize)
    return filtered.slice(0, 2)
  }, [minDrawSize])

  const initialSeedMap = useMemo(() => {
    const seeded = participants
      .filter((p) => typeof p.seed === 'number' && p.seed >= 1)
      .sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999))
    const slots: string[] = []
    seeded.forEach((p, idx) => {
      slots[idx] = p.id
    })
    return slots
  }, [participants])

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [format, setFormat] = useState<TournamentFormat>(category.format)
  const [drawSize, setDrawSize] = useState<number>(
    existingSettings.draw_size >= minDrawSize &&
      availableDrawSizes.includes(existingSettings.draw_size)
      ? existingSettings.draw_size
      : minDrawSize
  )
  const [drawName, setDrawName] = useState<string>(existingSettings.draw_name || category.name)
  const [stage, setStage] = useState<number>(existingSettings.stage || 1)
  const [groupSize, setGroupSize] = useState<number>(category.group_size || 4)
  const [advancePerGroup, setAdvancePerGroup] = useState<number>(category.advance_per_group || 2)
  const [separateClubs, setSeparateClubs] = useState<boolean>(existingSettings.separate_clubs)
  const [shuffleUnseeded, setShuffleUnseeded] = useState<boolean>(true)

  const allowedSeedCounts = useMemo(() => {
    const maxSeeds =
      format === 'knockout'
        ? Math.min(16, Math.floor(drawSize / 2), participants.length)
        : Math.min(16, participants.length)
    return [0, 2, 4, 8, 16].filter((c) => c <= maxSeeds)
  }, [format, drawSize, participants.length])

  const initialSeedCount = useMemo(() => {
    const existingCount = initialSeedMap.length
    if (existingCount === 0) return 0
    for (const c of [2, 4, 8, 16]) {
      if (existingCount <= c && c <= participants.length) return c
    }
    return 0
  }, [initialSeedMap.length, participants.length])

  const [seedCount, setSeedCount] = useState<number>(initialSeedCount)
  const [seedSlots, setSeedSlots] = useState<string[]>(() => {
    const arr = Array(16).fill('')
    initialSeedMap.forEach((id, i) => {
      if (i < 16) arr[i] = id
    })
    return arr
  })

  // Step 3: Layout & PDF Footer
  const [footerType, setFooterType] = useState<'seeding' | 'none'>(existingSettings.footer_type)
  const [colClub, setColClub] = useState<boolean>(existingSettings.columns.club)
  const [colMemberId, setColMemberId] = useState<boolean>(existingSettings.columns.member_id)
  const [colBirthDate, setColBirthDate] = useState<boolean>(existingSettings.columns.birth_date)
  const [refereeSignature, setRefereeSignature] = useState<string>(
    existingSettings.referee_signature
  )
  const [cityCountry, setCityCountry] = useState<string>(
    existingSettings.city_country || tournament?.location || 'Pohuwato, INA'
  )
  const [website, setWebsite] = useState<string>(existingSettings.website)

  const participantOptions = useMemo(() => {
    return participants
      .map((reg) => ({
        id: reg.id,
        label: registrationDisplayName(reg, category.type, athletesById),
        club: getParticipantClub(reg, athletesById),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id'))
  }, [participants, category.type, athletesById])

  const activeSeedCount = Math.min(seedCount, allowedSeedCounts[allowedSeedCounts.length - 1] ?? 0)

  const chosenSeedIds = useMemo(() => {
    const set = new Set<string>()
    for (let i = 0; i < activeSeedCount; i++) {
      if (seedSlots[i]) set.add(seedSlots[i])
    }
    return set
  }, [seedSlots, activeSeedCount])

  const assignedSeedsList = useMemo(() => {
    const list: { seed: number; regId: string; label: string; club: string }[] = []
    for (let i = 0; i < activeSeedCount; i++) {
      const regId = seedSlots[i]
      if (!regId) continue
      const opt = participantOptions.find((p) => p.id === regId)
      if (opt) {
        list.push({ seed: i + 1, regId, label: opt.label, club: opt.club })
      }
    }
    return list
  }, [activeSeedCount, seedSlots, participantOptions])

  const byeCount = format === 'knockout' ? Math.max(0, drawSize - participants.length) : 0

  const handleFinish = () => {
    const seedAssignments: Record<string, number> = {}
    assignedSeedsList.forEach((item, idx) => {
      seedAssignments[item.regId] = idx + 1
    })

    const settings: DrawSettings = {
      draw_size: format === 'knockout' ? drawSize : participants.length,
      draw_name: drawName.trim() || category.name,
      stage,
      consolation: 'none',
      footer_type: footerType,
      columns: {
        club: colClub,
        member_id: colMemberId,
        birth_date: colBirthDate,
      },
      separate_clubs: separateClubs,
      draw_date: new Date().toISOString(),
      referee_signature: refereeSignature.trim(),
      city_country: cityCountry.trim() || tournament?.location || 'Pohuwato, INA',
      website: website.trim(),
      total_seeds: assignedSeedsList.length,
    }

    onConfirm({
      format,
      drawSize,
      groupSize,
      advancePerGroup,
      shuffleUnseeded,
      separateClubs,
      seedAssignments,
      drawSettings: settings,
    })
  }

  const stepMeta: Record<1 | 2 | 3 | 4, { title: string; desc: string }> = {
    1: {
      title: 'Draw Arrangement',
      desc: 'Pilih sistem pertandingan untuk kategori ini',
    },
    2: {
      title: 'Main Draw & Seeding',
      desc: 'Atur ukuran bagan, pemisahan klub, dan pemain unggulan',
    },
    3: {
      title: 'Layout & Format PDF',
      desc: 'Pilih kolom tambahan, footer, dan nama penandatangan pada dokumen bagan',
    },
    4: {
      title: 'Finish — Verifikasi Drawing',
      desc: 'Periksa kembali seluruh pengaturan sebelum membuat bagan pertandingan',
    },
  }

  const selectedColsText = [
    colClub ? 'Club' : null,
    colMemberId ? 'Member ID' : null,
    colBirthDate ? 'Date of Birth' : null,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
      <div className="bg-slate-800 rounded-2xl max-w-2xl w-full border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header bergaya BTP Draw Wizard */}
        <div className="bg-gradient-to-r from-indigo-900 via-blue-900 to-amber-700/80 px-5 py-4 text-white border-b border-slate-700">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold">
                Draw Wizard • Langkah {step} dari 4
              </p>
              <h2 className="text-lg font-bold leading-tight mt-0.5 text-white!">
                {stepMeta[step].title}
              </h2>
              <p className="text-xs text-blue-100 mt-0.5">
                {category.name} — <strong>{participants.length} Main Draw Entries</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-xs font-semibold text-white! transition"
            >
              ✕
            </button>
          </div>

          {/* Stepper Bar */}
          <div className="grid grid-cols-4 gap-1.5 mt-3">
            {([1, 2, 3, 4] as const).map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition ${
                  s <= step ? 'bg-amber-300' : 'bg-white/20'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Pilih Sistem Drawing (Draw Type)
                </label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="knockout">Elimination (Sistem Gugur)</option>
                  <option value="group_knockout">Group / Pool + Elimination</option>
                  <option value="round_robin">Round Robin (Fase Grup Penuh)</option>
                </select>
                <p className="text-xs text-slate-400 mt-2">{FORMAT_INFO[format].description}</p>
              </div>

              {/* Ilustrasi mini seperti Draw Wizard BTP */}
              <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-6 flex flex-col items-center justify-center text-center gap-3">
                {format === 'knockout' ? (
                  <svg
                    viewBox="0 0 180 96"
                    className="w-44 h-24 text-indigo-400"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  >
                    <path d="M12 16 H56 V36 H12" />
                    <path d="M12 60 H56 V80 H12" />
                    <path d="M56 26 H112 V70 H56" />
                    <path d="M112 48 H168" strokeWidth="3" />
                    <circle cx="168" cy="48" r="4" fill="currentColor" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 180 96"
                    className="w-44 h-24 text-emerald-400"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <rect x="14" y="14" width="64" height="68" rx="6" />
                    <line x1="14" y1="30" x2="78" y2="30" />
                    <line x1="14" y1="47" x2="78" y2="47" />
                    <line x1="14" y1="64" x2="78" y2="64" />
                    <path d="M88 48 H114" strokeWidth="2.5" />
                    <path d="M114 28 H144 V68 H114" strokeWidth="2.5" />
                    <path d="M144 48 H168" strokeWidth="2.5" />
                  </svg>
                )}
                <div>
                  <p className="text-sm font-bold text-white">{FORMAT_INFO[format].title}</p>
                  <p className="text-xs text-slate-400">{FORMAT_INFO[format].subtitle}</p>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {format === 'knockout' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Size Of Main Draw
                    </label>
                    <select
                      value={drawSize}
                      onChange={(e) => setDrawSize(Number(e.target.value))}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    >
                      {availableDrawSizes.map((s) => (
                        <option key={s} value={s}>
                          {s} Slot ({Math.max(0, s - participants.length)} Bye)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Peserta / Grup
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={16}
                        value={groupSize}
                        onChange={(e) => setGroupSize(Math.max(2, Number(e.target.value) || 4))}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    {format === 'group_knockout' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Lolos / Grup
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, groupSize - 1)}
                          value={advancePerGroup}
                          onChange={(e) =>
                            setAdvancePerGroup(Math.max(1, Number(e.target.value) || 2))
                          }
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Stage
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={stage}
                    onChange={(e) => setStage(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nama Draw (Judul di Bagan & PDF)
                </label>
                <input
                  type="text"
                  value={drawName}
                  onChange={(e) => setDrawName(e.target.value)}
                  placeholder={category.name}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-slate-700 bg-slate-900/50 p-3.5">
                {format === 'knockout' && (
                  <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={separateClubs}
                      onChange={(e) => setSeparateClubs(e.target.checked)}
                      className="mt-0.5 rounded border-slate-600"
                    />
                    <span>
                      <strong>Club Separation (Pisahkan Klub / PB)</strong> — Mencegah pemain atau
                      pasangan dari PB yang sama langsung bertemu di Ronde 1.
                    </span>
                  </label>
                )}
                <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleUnseeded}
                    onChange={(e) => setShuffleUnseeded(e.target.checked)}
                    className="mt-0.5 rounded border-slate-600"
                  />
                  <span>
                    <strong>Acak peserta non-unggulan</strong> — Mengundi posisi slot peserta secara
                    acak (unggulan tetap ditempatkan di posisi standar BWF).
                  </span>
                </label>
              </div>

              {/* Pengaturan Unggulan / Seeded Players */}
              <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-white uppercase tracking-wide">
                      Seeded Players (Pemain Unggulan)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Unggulan ditempatkan di posisi baku BWF (1/8, 2/8, dst.) dan diprioritaskan
                      mendapat BYE.
                    </p>
                  </div>
                  <select
                    value={activeSeedCount}
                    onChange={(e) => setSeedCount(Number(e.target.value))}
                    className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {allowedSeedCounts.map((c) => (
                      <option key={c} value={c}>
                        {c === 0 ? 'Tanpa Unggulan' : `${c} Unggulan`}
                      </option>
                    ))}
                  </select>
                </div>

                {activeSeedCount > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {Array.from({ length: activeSeedCount }, (_, idx) => {
                      const currentVal = seedSlots[idx] ?? ''
                      return (
                        <div key={idx} className="space-y-1">
                          <label className="block text-[11px] font-semibold text-indigo-300">
                            Unggulan [{idx + 1}/{activeSeedCount}]
                          </label>
                          <select
                            value={currentVal}
                            onChange={(e) => {
                              const next = [...seedSlots]
                              next[idx] = e.target.value
                              setSeedSlots(next)
                            }}
                            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="">-- Pilih Peserta --</option>
                            {participantOptions.map((opt) => {
                              const usedElsewhere =
                                chosenSeedIds.has(opt.id) && currentVal !== opt.id
                              return (
                                <option key={opt.id} value={opt.id} disabled={usedElsewhere}>
                                  {opt.label}
                                  {opt.club ? ` (${opt.club})` : ''}
                                </option>
                              )
                            })}
                          </select>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Footer PDF Draw
                </label>
                <select
                  value={footerType}
                  onChange={(e) => setFooterType(e.target.value as 'seeding' | 'none')}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  <option value="seeding">
                    Seeding (Daftar Unggulan, Alternates, Tanggal Draw & Tanda Tangan)
                  </option>
                  <option value="none">Tanpa Kotak Footer</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Columns (Kolom Informasi di Samping Bagan)
                </label>
                <div className="rounded-xl border border-slate-700 bg-slate-900/50 divide-y divide-slate-700/60">
                  <label className="flex items-center gap-3 px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={colClub}
                      onChange={(e) => setColClub(e.target.checked)}
                      className="rounded border-slate-600"
                    />
                    <span>
                      <strong>Club</strong> (Nama PB / Klub Asal Atlet)
                    </span>
                  </label>
                  <label className="flex items-center gap-3 px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={colMemberId}
                      onChange={(e) => setColMemberId(e.target.checked)}
                      className="rounded border-slate-600"
                    />
                    <span>
                      <strong>Member ID</strong> (ID PBSI / NIK)
                    </span>
                  </label>
                  <label className="flex items-center gap-3 px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={colBirthDate}
                      onChange={(e) => setColBirthDate(e.target.checked)}
                      className="rounded border-slate-600"
                    />
                    <span>
                      <strong>Date of Birth</strong> (Tanggal Lahir Atlet)
                    </span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Nama Referee / Penandatangan (Signature)
                  </label>
                  <input
                    type="text"
                    value={refereeSignature}
                    onChange={(e) => setRefereeSignature(e.target.value)}
                    placeholder="Contoh: Moh. Rosli"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Kota, Negara (City, Country)
                  </label>
                  <input
                    type="text"
                    value={cityCountry}
                    onChange={(e) => setCityCountry(e.target.value)}
                    placeholder="Contoh: Pohuwato, INA"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Website Turnamen (Opsional, tampil di header & footer PDF)
                </label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="Contoh: turnamen-pbsipohuwato.vercel.app"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              {hasExistingMatches && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-300">
                  <strong>Perhatian:</strong> Kategori ini sudah memiliki bagan/jadwal sebelumnya.
                  Menekan <strong>Finish</strong> akan mengganti bagan & jadwal lama dengan hasil
                  drawing baru.
                </div>
              )}

              <div className="rounded-xl border border-slate-700 overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-900/80 border-b border-slate-700 text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">Name</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5 text-center">Size</th>
                      <th className="px-3 py-2.5 text-center">Entries</th>
                      <th className="px-3 py-2.5 text-center">Bye</th>
                      <th className="px-3 py-2.5 text-center">Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60">
                    <tr>
                      <td className="px-3 py-2.5 font-semibold text-white">
                        {drawName.trim() || category.name}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">
                        {format === 'knockout'
                          ? 'Elimination'
                          : format === 'group_knockout'
                            ? 'Group + KO'
                            : 'Round Robin'}
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-white">
                        {format === 'knockout' ? drawSize : `Grup ${groupSize}`}
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-300">
                        {participants.length}
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-300">{byeCount}</td>
                      <td className="px-3 py-2.5 text-center text-slate-300">{stage}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3 space-y-1">
                  <p className="text-slate-400">Pengaturan Drawing</p>
                  <p className="text-white">
                    Club Separation: <strong>{separateClubs ? 'Aktif' : 'Nonaktif'}</strong>
                  </p>
                  <p className="text-white">
                    Acak Non-Unggulan: <strong>{shuffleUnseeded ? 'Ya' : 'Tidak'}</strong>
                  </p>
                  <p className="text-white">
                    Kolom PDF: <strong>{selectedColsText || 'Standar'}</strong>
                  </p>
                </div>
                <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3 space-y-1">
                  <p className="text-slate-400">Info Dokumen PDF</p>
                  <p className="text-white">
                    Footer: <strong>{footerType === 'seeding' ? 'Seeding & TTD' : 'Minimal'}</strong>
                  </p>
                  <p className="text-white">
                    Signature: <strong>{refereeSignature.trim() || '-'}</strong>
                  </p>
                  <p className="text-white">
                    Lokasi: <strong>{cityCountry.trim() || '-'}</strong>
                  </p>
                </div>
              </div>

              {assignedSeedsList.length > 0 && (
                <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3.5">
                  <p className="text-xs font-bold text-indigo-300 mb-2">
                    Daftar Unggulan ({assignedSeedsList.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {assignedSeedsList.map((s, idx) => (
                      <div key={s.regId} className="flex items-center gap-2 text-slate-200">
                        <span className="font-mono text-[11px] font-bold text-indigo-400">
                          [{idx + 1}/{assignedSeedsList.length}]
                        </span>
                        <span className="truncate">{s.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Buttons seperti BTP (< Back | Next > / Finish | Cancel) */}
        <div className="px-5 py-3.5 border-t border-slate-700 bg-slate-900/60 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg bg-slate-700 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-600 transition disabled:opacity-50"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
                className="rounded-lg border border-slate-600 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-700 transition disabled:opacity-50"
              >
                &lt; Back
              </button>
            )}

            {step < 4 ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
              >
                Next &gt;
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleFinish}
                className="rounded-lg bg-emerald-600 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-500 transition disabled:opacity-50"
              >
                {busy ? 'Membuat Drawing...' : '✓ Finish & Buat Drawing'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
