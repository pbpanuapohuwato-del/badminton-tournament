'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { CategoryType, Tables, TournamentFormat } from '@/utils/database.types'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'

type SubMatchType = 'single' | 'double'

const TYPE_LABEL: Record<CategoryType, string> = {
  single: 'Tunggal (Single)',
  double: 'Ganda (Double)',
  team: 'Beregu (Team)',
}

const FORMAT_LABEL: Record<TournamentFormat, string> = {
  knockout: 'Sistem Gugur',
  group_knockout: 'Fase Grup/Pool + Gugur',
  round_robin: 'Fase Grup/Pool Penuh (Round Robin)',
}

function defaultTeamStructure(count: number): SubMatchType[] {
  if (count === 5) return ['single', 'single', 'double', 'double', 'single']
  return Array.from({ length: count }, (_, idx) => (idx % 2 === 1 ? 'double' : 'single'))
}

function parseTeamStructure(raw: unknown, count: number): SubMatchType[] {
  if (Array.isArray(raw)) {
    const valid = raw.filter((v): v is SubMatchType => v === 'single' || v === 'double')
    if (valid.length === count) return valid
  }
  return defaultTeamStructure(count)
}

async function fetchCategoriesAndTournaments(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  isSuperAdmin: boolean
) {
  const [catResult, tourRaw, taRes] = await Promise.all([
    supabase.from('categories').select('*').order('created_at', { ascending: false }),
    supabase.from('tournaments').select('*').order('start_date', { ascending: true }),
    isSuperAdmin
      ? Promise.resolve({ data: [] as Tables<'tournament_admins'>[], error: null })
      : supabase.from('tournament_admins').select('*').eq('user_id', userId),
  ])

  const assignedIds = new Set((taRes.data ?? []).map((a) => a.tournament_id))
  const filteredTours = (tourRaw.data ?? []).filter(
    (t) => isSuperAdmin || t.created_by === userId || assignedIds.has(t.id)
  )

  return {
    catResult,
    tourResult: { data: filteredTours, error: tourRaw.error ?? taRes.error },
  }
}

export default function ManageCategoriesClient({
  backHref,
  userId,
  isSuperAdmin,
}: {
  backHref: string
  userId: string
  isSuperAdmin: boolean
}) {
  const [categories, setCategories] = useState<Tables<'categories'>[]>([])
  const [tournaments, setTournaments] = useState<Tables<'tournaments'>[]>([])
  const [filterTournamentId, setFilterTournamentId] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [tournamentId, setTournamentId] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState<CategoryType>('single')
  const [format, setFormat] = useState<TournamentFormat>('knockout')
  const [eligibilityScope, setEligibilityScope] = useState<
    'open' | 'pohuwato_only' | 'pohuwato_members_only'
  >('open')
  const [registrationFee, setRegistrationFee] = useState('')
  const [groupSize, setGroupSize] = useState('4')
  const [advancePerGroup, setAdvancePerGroup] = useState('2')
  const [teamMatchCount, setTeamMatchCount] = useState('3')
  const [teamStructure, setTeamStructure] = useState<SubMatchType[]>(defaultTeamStructure(3))

  const router = useRouter()
  const supabase = createClient()

  const apply = useCallback(
    (result: Awaited<ReturnType<typeof fetchCategoriesAndTournaments>>) => {
      if (result.tourResult.error) {
        setErrorMsg(`Gagal memuat turnamen: ${result.tourResult.error.message}`)
      } else {
        const tours = result.tourResult.data ?? []
        setTournaments(tours)
        setTournamentId((current) => current || (tours[0]?.id ?? ''))

        if (result.catResult.error) {
          setErrorMsg(`Gagal memuat kategori: ${result.catResult.error.message}`)
        } else {
          const allowedIds = new Set(tours.map((t) => t.id))
          const cats = (result.catResult.data ?? []).filter(
            (c) => isSuperAdmin || allowedIds.has(c.tournament_id)
          )
          setCategories(cats)
        }
      }

      setLoading(false)
    },
    [isSuperAdmin]
  )

  useEffect(() => {
    let active = true
    void fetchCategoriesAndTournaments(supabase, userId, isSuperAdmin).then((res) => {
      if (active) apply(res)
    })
    return () => {
      active = false
    }
  }, [supabase, userId, isSuperAdmin, apply])

  const refresh = () => {
    void fetchCategoriesAndTournaments(supabase, userId, isSuperAdmin).then(apply)
  }

  const titleOf = (id: string) => tournaments.find((t) => t.id === id)?.title

  const resetForm = (defaultTourId?: string) => {
    setEditingId(null)
    setTournamentId(defaultTourId ?? tournaments[0]?.id ?? '')
    setName('')
    setType('single')
    setFormat('knockout')
    setEligibilityScope('open')
    setRegistrationFee('')
    setGroupSize('4')
    setAdvancePerGroup('2')
    setTeamMatchCount('3')
    setTeamStructure(defaultTeamStructure(3))
  }

  const openCreateModal = () => {
    resetForm(filterTournamentId !== 'all' ? filterTournamentId : undefined)
    setErrorMsg('')
    setShowModal(true)
  }

  const openEditModal = (c: Tables<'categories'>) => {
    const count = c.team_match_count ?? 3
    setEditingId(c.id)
    setTournamentId(c.tournament_id)
    setName(c.name)
    setType(c.type)
    setFormat(c.format)
    setEligibilityScope(
      c.eligibility_scope === 'pohuwato_members_only'
        ? 'pohuwato_members_only'
        : c.eligibility_scope === 'pohuwato_only'
          ? 'pohuwato_only'
          : 'open'
    )
    setRegistrationFee(c.registration_fee != null ? String(c.registration_fee) : '')
    setGroupSize(String(c.group_size))
    setAdvancePerGroup(String(c.advance_per_group))
    setTeamMatchCount(String(count))
    setTeamStructure(parseTeamStructure(c.team_structure, count))
    setErrorMsg('')
    setShowModal(true)
  }

  const handleTeamCountChange = (val: string) => {
    setTeamMatchCount(val)
    const parsed = Math.max(1, Math.min(9, Number(val) || 3))
    setTeamStructure((prev) => {
      if (prev.length === parsed) return prev
      const next = defaultTeamStructure(parsed)
      for (let i = 0; i < Math.min(prev.length, parsed); i++) {
        next[i] = prev[i]
      }
      return next
    })
  }

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setErrorMsg('')

    const count = type === 'team' ? Math.max(1, Number(teamMatchCount) || 3) : null

    const payload = {
      tournament_id: tournamentId,
      name: name.trim(),
      type,
      format,
      eligibility_scope: eligibilityScope,
      registration_fee: registrationFee ? Number(registrationFee) : null,
      group_size: format === 'knockout' ? 4 : Math.max(2, Number(groupSize) || 4),
      advance_per_group:
        format === 'group_knockout' ? Math.max(1, Number(advancePerGroup) || 2) : 2,
      team_match_count: count,
      team_structure: type === 'team' && count ? teamStructure.slice(0, count) : null,
    }

    const { error } = editingId
      ? await supabase.from('categories').update(payload).eq('id', editingId)
      : await supabase.from('categories').insert(payload)

    setSubmitting(false)

    if (error) {
      setErrorMsg(`Gagal menyimpan kategori: ${error.message}`)
      return
    }

    resetForm()
    setShowModal(false)
    refresh()
  }

  const handleDelete = (id: string) => {
    setConfirmDialog({
      title: 'Hapus Kategori?',
      message:
        'Menghapus kategori juga akan menghapus seluruh pendaftaran dan pertandingan di dalamnya.',
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('categories').delete().eq('id', id)
        if (error) {
          setErrorMsg(`Gagal menghapus: ${error.message}`)
        } else {
          refresh()
        }
      },
    })
  }

  const visibleCategories =
    filterTournamentId === 'all'
      ? categories
      : categories.filter((c) => c.tournament_id === filterTournamentId)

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
            <h1 className="text-2xl font-bold">Kelola Kategori Pertandingan</h1>
            <p className="text-slate-400 text-sm">
              Atur nomor tanding (Tunggal / Ganda / Beregu) dan format pertandingan (Gugur / Fase Grup).
            </p>
          </div>
          <button
            onClick={openCreateModal}
            disabled={tournaments.length === 0}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
          >
            + Tambah Kategori
          </button>
        </div>

        {errorMsg && (
          <div className="mb-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {tournaments.length > 0 && (
          <div className="mb-6 flex items-center gap-3">
            <label className="text-xs text-slate-400">Filter Turnamen:</label>
            <select
              value={filterTournamentId}
              onChange={(e) => setFilterTournamentId(e.target.value)}
              className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">Semua Turnamen</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {tournaments.length === 0 && !loading ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Buat turnamen terlebih dahulu sebelum menambahkan kategori.
          </div>
        ) : loading ? (
          <p className="text-center text-slate-400 py-10">Memuat data kategori...</p>
        ) : visibleCategories.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Belum ada kategori pertandingan pada pilihan ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {visibleCategories.map((c) => {
              const subList =
                c.type === 'team'
                  ? parseTeamStructure(c.team_structure, c.team_match_count ?? 3)
                  : []
              return (
                <div
                  key={c.id}
                  className="bg-slate-800 p-6 rounded-xl border border-slate-700 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <h3 className="text-lg font-bold text-white">{c.name}</h3>
                      <span className="shrink-0 text-xs px-2.5 py-1 rounded-full font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                        {TYPE_LABEL[c.type]}
                      </span>
                    </div>
                    <p className="text-indigo-300 text-xs font-semibold mb-3">
                      🏆 Turnamen: {titleOf(c.tournament_id) || 'Turnamen Dihapus'}
                    </p>
                    <div className="text-xs text-slate-400 space-y-1.5 mb-4">
                      <p>
                        🧩 <strong>Format:</strong> {FORMAT_LABEL[c.format]}
                        {c.format === 'group_knockout' &&
                          ` (${c.group_size}/grup, lolos ${c.advance_per_group})`}
                        {c.format === 'round_robin' && ` (${c.group_size}/grup)`}
                      </p>
                      <p>
                        🌍 <strong>Peserta Diizinkan:</strong>{' '}
                        {c.eligibility_scope === 'pohuwato_members_only'
                          ? '🏛️ Khusus PB Anggota Resmi PBSI Pohuwato'
                          : c.eligibility_scope === 'pohuwato_only'
                            ? '📍 Lokal Domisili Pohuwato (Anggota PBSI & Non-Anggota)'
                            : '🌐 Terbuka / Open (Semua PB termasuk Luar Daerah)'}
                      </p>
                      {c.type === 'team' && (
                        <p>
                          👥 <strong>Susunan Beregu ({c.team_match_count ?? 3} Partai):</strong>{' '}
                          {subList.map((s, i) => `P${i + 1}: ${s === 'double' ? 'Ganda' : 'Tunggal'}`).join(', ')}
                        </p>
                      )}
                      <p>
                        💰 <strong>Biaya Pendaftaran:</strong>{' '}
                        {c.registration_fee != null
                          ? `Rp ${Number(c.registration_fee).toLocaleString('id-ID')}`
                          : 'Gratis'}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 border-t border-slate-700 pt-4">
                    <button
                      onClick={() => openEditModal(c)}
                      className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-600 transition"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => void handleDelete(c.id)}
                      className="rounded-lg bg-red-600/10 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/20 transition border border-red-500/20"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-lg w-full p-6 border border-slate-700 max-h-[90vh] overflow-y-auto">
              <h2 className="text-xl font-bold mb-4">
                {editingId ? 'Edit Kategori' : 'Tambah Kategori Baru'}
              </h2>
              <form onSubmit={handleSaveCategory} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Pilih Turnamen
                  </label>
                  <select
                    value={tournamentId}
                    onChange={(e) => setTournamentId(e.target.value)}
                    required
                    disabled={Boolean(editingId)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none disabled:opacity-60"
                  >
                    {tournaments.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Nama Kategori
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    placeholder="Contoh: Tunggal Putra Dewasa / Beregu Putra"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Jenis Pertandingan
                    </label>
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value as CategoryType)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="single">Tunggal (Single)</option>
                      <option value="double">Ganda (Double)</option>
                      <option value="team">Beregu (Team)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Biaya Pendaftaran (Opsional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={registrationFee}
                      onChange={(e) => setRegistrationFee(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                      placeholder="Contoh: 50000"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Format Pertandingan
                  </label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="knockout">Sistem Gugur (Knockout)</option>
                    <option value="group_knockout">Fase Grup/Pool + Sistem Gugur</option>
                    <option value="round_robin">Fase Grup/Pool Penuh (Round Robin)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Cakupan Peserta (Lokal Pohuwato vs Open)
                  </label>
                  <select
                    value={eligibilityScope}
                    onChange={(e) =>
                      setEligibilityScope(
                        e.target.value as 'open' | 'pohuwato_only' | 'pohuwato_members_only'
                      )
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="open">
                      🌐 Terbuka / Open (Semua PB termasuk Luar Daerah)
                    </option>
                    <option value="pohuwato_only">
                      📍 Lokal Domisili Pohuwato (PB Anggota PBSI &amp; PB Lokal Non-Anggota)
                    </option>
                    <option value="pohuwato_members_only">
                      🏛️ Khusus Anggota Resmi PBSI Pohuwato (Hanya PB Disahkan Pengkab)
                    </option>
                  </select>
                </div>

                {format !== 'knockout' && (
                  <div className="grid grid-cols-2 gap-4 bg-slate-900/60 p-3 rounded-lg border border-slate-700">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Peserta per Grup/Pool
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={16}
                        value={groupSize}
                        onChange={(e) => setGroupSize(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    {format === 'group_knockout' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Lolos per Grup
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={8}
                          value={advancePerGroup}
                          onChange={(e) => setAdvancePerGroup(e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                {type === 'team' && (
                  <div className="bg-slate-900/60 p-4 rounded-lg border border-slate-700 space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Jumlah Partai per Pertemuan Beregu
                      </label>
                      <select
                        value={teamMatchCount}
                        onChange={(e) => handleTeamCountChange(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="3">3 Partai (Best of 3)</option>
                        <option value="5">5 Partai (Best of 5)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-2">
                        Susunan Partai:
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {teamStructure.map((sub, index) => (
                          <div key={index} className="flex flex-col gap-1">
                            <span className="text-[11px] text-slate-400">Partai {index + 1}</span>
                            <select
                              value={sub}
                              onChange={(e) => {
                                const next = [...teamStructure]
                                next[index] = e.target.value as SubMatchType
                                setTeamStructure(next)
                              }}
                              className="rounded bg-slate-800 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            >
                              <option value="single">Tunggal</option>
                              <option value="double">Ganda</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-600 transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      </div>
    </div>
  )
}
