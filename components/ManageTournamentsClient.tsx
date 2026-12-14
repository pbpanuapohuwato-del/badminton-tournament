'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { Tables, TournamentStatus } from '@/utils/database.types'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'

const STATUS_STYLE: Record<TournamentStatus, string> = {
  draft: 'bg-slate-700 text-slate-300',
  registration: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  ongoing: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  completed: 'bg-slate-700 text-slate-300',
}

const STATUS_LABEL: Record<TournamentStatus, string> = {
  draft: 'Draft',
  registration: 'Pendaftaran Dibuka',
  ongoing: 'Sedang Berlangsung',
  completed: 'Selesai',
}

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date(`${value}T00:00:00`))

async function fetchTournamentsData(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  isSuperAdmin: boolean
) {
  const [tourRes, taRes, adminProfilesRes] = await Promise.all([
    supabase.from('tournaments').select('*').order('created_at', { ascending: false }),
    supabase.from('tournament_admins').select('*'),
    isSuperAdmin
      ? supabase.from('profiles').select('*').eq('role', 'tournament_admin').order('full_name')
      : Promise.resolve({ data: [] as Tables<'profiles'>[], error: null }),
  ])

  const assignments = taRes.data ?? []
  const assignedIds = new Set(
    assignments.filter((a) => a.user_id === userId).map((a) => a.tournament_id)
  )
  const filteredTournaments = (tourRes.data ?? []).filter(
    (t) => isSuperAdmin || t.created_by === userId || assignedIds.has(t.id)
  )

  return {
    tournaments: filteredTournaments,
    error: tourRes.error ?? taRes.error ?? adminProfilesRes.error,
    assignments,
    adminProfiles: adminProfilesRes.data ?? [],
  }
}

export default function ManageTournamentsClient({
  backHref,
  userId,
  isSuperAdmin,
}: {
  backHref: string
  userId: string
  isSuperAdmin: boolean
}) {
  const [tournaments, setTournaments] = useState<Tables<'tournaments'>[]>([])
  const [assignments, setAssignments] = useState<Tables<'tournament_admins'>[]>([])
  const [adminProfiles, setAdminProfiles] = useState<Tables<'profiles'>[]>([])
  const [panelTournament, setPanelTournament] = useState<Tables<'tournaments'> | null>(null)
  const [selectedAdminIds, setSelectedAdminIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [location, setLocation] = useState('')
  const [status, setStatus] = useState<TournamentStatus>('draft')

  const router = useRouter()
  const supabase = createClient()

  const applyResult = useCallback(
    (res: Awaited<ReturnType<typeof fetchTournamentsData>>) => {
      if (res.error) {
        setErrorMsg(`Gagal memuat turnamen: ${res.error.message}`)
      } else {
        setTournaments(res.tournaments)
        setAssignments(res.assignments)
        setAdminProfiles(res.adminProfiles)
      }
      setLoading(false)
    },
    []
  )

  useEffect(() => {
    let active = true
    void fetchTournamentsData(supabase, userId, isSuperAdmin).then((res) => {
      if (active) applyResult(res)
    })
    return () => {
      active = false
    }
  }, [supabase, userId, isSuperAdmin, applyResult])

  const refresh = () => {
    void fetchTournamentsData(supabase, userId, isSuperAdmin).then(applyResult)
  }

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setDescription('')
    setStartDate('')
    setEndDate('')
    setLocation('')
    setStatus('draft')
  }

  const openCreateModal = () => {
    resetForm()
    setErrorMsg('')
    setShowModal(true)
  }

  const openEditModal = (t: Tables<'tournaments'>) => {
    setEditingId(t.id)
    setName(t.title)
    setDescription(t.description ?? '')
    setStartDate(t.start_date)
    setEndDate(t.end_date)
    setLocation(t.location ?? '')
    setStatus(t.status ?? 'draft')
    setErrorMsg('')
    setShowModal(true)
  }

  const handleSaveTournament = async (e: React.FormEvent) => {
    e.preventDefault()
    if (endDate < startDate) {
      setErrorMsg('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.')
      return
    }

    setSubmitting(true)
    setErrorMsg('')

    if (editingId) {
      const { error } = await supabase
        .from('tournaments')
        .update({
          title: name.trim(),
          description: description.trim() || null,
          start_date: startDate,
          end_date: endDate,
          location: location.trim() || null,
          status,
        })
        .eq('id', editingId)

      setSubmitting(false)

      if (error) {
        setErrorMsg(`Gagal memperbarui turnamen: ${error.message}`)
        return
      }
    } else {
      const { error } = await supabase.from('tournaments').insert({
        title: name.trim(),
        description: description.trim() || null,
        start_date: startDate,
        end_date: endDate,
        location: location.trim() || null,
        status,
        created_by: userId,
      })

      setSubmitting(false)

      if (error) {
        setErrorMsg(`Gagal menambah turnamen: ${error.message}`)
        return
      }
    }

    resetForm()
    setShowModal(false)
    refresh()
  }

  const handleQuickStatusChange = async (id: string, nextStatus: TournamentStatus) => {
    setErrorMsg('')
    const { error } = await supabase
      .from('tournaments')
      .update({ status: nextStatus })
      .eq('id', id)

    if (error) {
      setErrorMsg(`Gagal mengubah status: ${error.message}`)
    } else {
      refresh()
    }
  }

  const openPanelModal = (t: Tables<'tournaments'>) => {
    const currentIds = assignments
      .filter((a) => a.tournament_id === t.id)
      .map((a) => a.user_id)
    setSelectedAdminIds(currentIds)
    setPanelTournament(t)
    setErrorMsg('')
  }

  const handleSavePanitia = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!panelTournament) return
    setSubmitting(true)
    setErrorMsg('')

    const { error: delErr } = await supabase
      .from('tournament_admins')
      .delete()
      .eq('tournament_id', panelTournament.id)

    if (delErr) {
      setSubmitting(false)
      setErrorMsg(`Gagal memperbarui panitia: ${delErr.message}`)
      return
    }

    if (selectedAdminIds.length > 0) {
      const { error: insErr } = await supabase.from('tournament_admins').insert(
        selectedAdminIds.map((uid) => ({
          tournament_id: panelTournament.id,
          user_id: uid,
        }))
      )
      if (insErr) {
        setSubmitting(false)
        setErrorMsg(`Gagal menyimpan panitia: ${insErr.message}`)
        return
      }
    }

    setSubmitting(false)
    setPanelTournament(null)
    refresh()
  }

  const handleDelete = (id: string) => {
    setConfirmDialog({
      title: 'Hapus Turnamen?',
      message:
        'Menghapus turnamen juga akan menghapus seluruh kategori dan data peserta di dalamnya.',
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('tournaments').delete().eq('id', id)
        if (error) {
          setErrorMsg(`Gagal menghapus: ${error.message}`)
        } else {
          refresh()
        }
      },
    })
  }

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
            <h1 className="text-2xl font-bold">Kelola Turnamen Badminton</h1>
            <p className="text-slate-400 text-sm">
              Buat turnamen dan atur status pendaftaran (ubah ke Pendaftaran Dibuka agar klub/atlet bisa mendaftar).
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition"
          >
            + Buat Turnamen Baru
          </button>
        </div>

        {errorMsg && (
          <div className="mb-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat data turnamen...</p>
        ) : tournaments.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Belum ada turnamen yang dibuat. Silakan buat turnamen pertama Anda!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {tournaments.map((t) => {
              const currentStatus = t.status ?? 'draft'
              return (
                <div
                  key={t.id}
                  className="bg-slate-800 p-6 rounded-xl border border-slate-700 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-3">
                      <h3 className="text-lg font-bold text-white">{t.title}</h3>
                      <span
                        className={`shrink-0 text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_STYLE[currentStatus]}`}
                      >
                        {STATUS_LABEL[currentStatus]}
                      </span>
                    </div>
                    <p className="text-slate-400 text-sm mb-4">
                      {t.description || 'Tidak ada deskripsi.'}
                    </p>
                    <div className="text-xs text-slate-400 space-y-1 mb-4">
                      <p>
                        📅 <strong>Tanggal:</strong> {formatDate(t.start_date)} s/d{' '}
                        {formatDate(t.end_date)}
                      </p>
                      <p>
                        📍 <strong>Lokasi:</strong> {t.location || 'Belum ditentukan'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-2 border-t border-slate-700 pt-4">
                    <select
                      aria-label={`Status ${t.title}`}
                      value={currentStatus}
                      onChange={(e) =>
                        void handleQuickStatusChange(t.id, e.target.value as TournamentStatus)
                      }
                      className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="draft">Status: Draft</option>
                      <option value="registration">Status: Pendaftaran Dibuka</option>
                      <option value="ongoing">Status: Sedang Berlangsung</option>
                      <option value="completed">Status: Selesai</option>
                    </select>
                    <div className="flex flex-wrap gap-2">
                      {isSuperAdmin && (
                        <button
                          onClick={() => openPanelModal(t)}
                          className="rounded-lg bg-indigo-600/20 border border-indigo-500/30 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/30 transition"
                        >
                          👥 Panitia ({assignments.filter((a) => a.tournament_id === t.id).length})
                        </button>
                      )}
                      <button
                        onClick={() => openEditModal(t)}
                        className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-600 transition"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => void handleDelete(t.id)}
                        className="rounded-lg bg-red-600/10 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/20 transition border border-red-500/20"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-md w-full p-6 border border-slate-700 max-h-[90vh] overflow-y-auto">
              <h2 className="text-xl font-bold mb-4">
                {editingId ? 'Edit Turnamen' : 'Buat Turnamen Baru'}
              </h2>
              <form onSubmit={handleSaveTournament} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Nama Turnamen
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    placeholder="Contoh: Kejuaraan Terbuka 2026"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Deskripsi
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    placeholder="Keterangan singkat turnamen..."
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Tanggal Mulai
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Tanggal Selesai
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(e) => setEndDate(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Lokasi</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    placeholder="Contoh: GOR Indoor Badminton"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TournamentStatus)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="draft">Draft</option>
                    <option value="registration">Pendaftaran Dibuka</option>
                    <option value="ongoing">Sedang Berlangsung</option>
                    <option value="completed">Selesai</option>
                  </select>
                </div>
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
        {panelTournament && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-md w-full p-6 border border-slate-700 space-y-4">
              <div>
                <h2 className="text-lg font-bold">Tetapkan Panitia Turnamen</h2>
                <p className="text-xs text-slate-400 mt-0.5">{panelTournament.title}</p>
              </div>
              <form onSubmit={handleSavePanitia} className="space-y-4">
                {adminProfiles.length === 0 ? (
                  <p className="text-xs text-slate-400 bg-slate-900/60 p-3 rounded-lg border border-slate-700">
                    Belum ada akun ber-role <strong>Admin Turnamen</strong>. Ubah role pengguna di menu{' '}
                    <strong>Kelola Pengguna & Role</strong> terlebih dahulu.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto bg-slate-900/60 p-3 rounded-lg border border-slate-700">
                    {adminProfiles.map((adm) => {
                      const checked = selectedAdminIds.includes(adm.id)
                      return (
                        <label
                          key={adm.id}
                          className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedAdminIds((prev) =>
                                checked ? prev.filter((id) => id !== adm.id) : [...prev, adm.id]
                              )
                            }
                          />
                          <span>{adm.full_name}</span>
                        </label>
                      )
                    })}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPanelTournament(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Panitia'}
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
