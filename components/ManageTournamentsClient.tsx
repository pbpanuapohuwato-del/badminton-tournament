'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { Tables, TournamentStatus } from '@/utils/database.types'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'
import ManageTvCodesModal from '@/components/ManageTvCodesModal'
import { resizePreserveAspectImage } from '@/utils/imageUpload'
import {
  FACILITY_PRESETS,
  emptyTournamentPublicInfo,
  parseTournamentPublicInfo,
  type HtmType,
  type ShuttlecockPolicy,
  type TournamentPublicInfo,
} from '@/utils/tournamentInfo'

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

type FormTabKey = 'identity' | 'categories' | 'registration' | 'technical' | 'spectators'

const FORM_TABS: { key: FormTabKey; shortLabel: string; fullTitle: string }[] = [
  { key: 'identity', shortLabel: '1. Identitas & Waktu', fullTitle: 'Identitas & Waktu Pelaksanaan' },
  { key: 'categories', shortLabel: '2. Kategori & Sistem', fullTitle: 'Kategori & Sistem Pertandingan' },
  { key: 'registration', shortLabel: '3. Pendaftaran', fullTitle: 'Informasi Pendaftaran & Pembayaran' },
  { key: 'technical', shortLabel: '4. Teknis & Hadiah', fullTitle: 'Teknis, Hadiah & Shuttlecock' },
  { key: 'spectators', shortLabel: '5. Info Penonton', fullTitle: 'Informasi Tambahan (Penonton & Umum)' },
]

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date(`${value}T00:00:00`))

async function fetchTournamentsData(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  isSuperAdmin: boolean
) {
  const [tourRes, taRes, adminProfilesRes, tvDisplaysRes] = await Promise.all([
    supabase.from('tournaments').select('*').order('created_at', { ascending: false }),
    supabase.from('tournament_admins').select('*'),
    isSuperAdmin
      ? supabase.from('profiles').select('*').order('full_name')
      : Promise.resolve({ data: [] as Tables<'profiles'>[], error: null }),
    supabase.from('tv_court_displays').select('*'),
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
    adminProfiles: [...(adminProfilesRes.data ?? [])].sort((a, b) => {
      const aHas = a.role === 'tournament_admin' || (a.roles ?? []).includes('tournament_admin')
      const bHas = b.role === 'tournament_admin' || (b.roles ?? []).includes('tournament_admin')
      if (aHas !== bHas) return aHas ? -1 : 1
      return a.full_name.localeCompare(b.full_name)
    }),
    tvDisplays: tvDisplaysRes.data ?? [],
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
  const [tvDisplays, setTvDisplays] = useState<Tables<'tv_court_displays'>[]>([])
  const [tvCodesTournament, setTvCodesTournament] = useState<Tables<'tournaments'> | null>(null)
  const [panelTournament, setPanelTournament] = useState<Tables<'tournaments'> | null>(null)
  const [selectedAdminIds, setSelectedAdminIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [uploadingAsset, setUploadingAsset] = useState<'poster' | 'qris' | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [activeTab, setActiveTab] = useState<FormTabKey>('identity')
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [location, setLocation] = useState('')
  const [status, setStatus] = useState<TournamentStatus>('draft')
  const [publicInfo, setPublicInfo] = useState<TournamentPublicInfo>(emptyTournamentPublicInfo)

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
        setTvDisplays(res.tvDisplays)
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

  const updateInfo = <K extends keyof TournamentPublicInfo>(
    key: K,
    value: TournamentPublicInfo[K]
  ) => {
    setPublicInfo((prev) => ({ ...prev, [key]: value }))
  }

  const toggleFacility = (label: string) => {
    setPublicInfo((prev) => {
      const exists = prev.facilities.includes(label)
      return {
        ...prev,
        facilities: exists
          ? prev.facilities.filter((f) => f !== label)
          : [...prev.facilities, label],
      }
    })
  }

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setDescription('')
    setStartDate('')
    setEndDate('')
    setLocation('')
    setStatus('draft')
    setPublicInfo(emptyTournamentPublicInfo())
    setActiveTab('identity')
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
    setPublicInfo(parseTournamentPublicInfo(t.public_info))
    setActiveTab('identity')
    setErrorMsg('')
    setShowModal(true)
  }

  const handleUploadAsset = async (
    file: File | undefined,
    kind: 'poster' | 'qris'
  ) => {
    if (!file) return
    setUploadingAsset(kind)
    setErrorMsg('')
    try {
      const resized = await resizePreserveAspectImage(file, kind === 'poster' ? 1400 : 900, 0.86)
      const folder = kind === 'poster' ? 'tournament-posters' : 'tournament-qris'
      const path = `${folder}/${userId}-${Date.now()}.webp`
      const { error: upErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, resized, { upsert: true, contentType: 'image/webp' })

      if (upErr) throw new Error(upErr.message)

      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      if (kind === 'poster') {
        updateInfo('poster_url', data.publicUrl)
      } else {
        updateInfo('qris_image_url', data.publicUrl)
      }
    } catch (err) {
      setErrorMsg(
        `Gagal mengunggah ${kind === 'poster' ? 'poster' : 'QRIS'}: ${
          err instanceof Error ? err.message : 'Terjadi kesalahan'
        }`
      )
    } finally {
      setUploadingAsset(null)
    }
  }

  const handleSaveTournament = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !startDate || !endDate) {
      setActiveTab('identity')
      setErrorMsg('Nama turnamen, tanggal mulai, dan tanggal selesai wajib diisi pada tab 1.')
      return
    }
    if (endDate < startDate) {
      setActiveTab('identity')
      setErrorMsg('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.')
      return
    }

    setSubmitting(true)
    setErrorMsg('')

    const payload = {
      title: name.trim(),
      description: description.trim() || null,
      start_date: startDate,
      end_date: endDate,
      location: location.trim() || null,
      status,
      public_info: publicInfo,
    }

    if (editingId) {
      const { error } = await supabase
        .from('tournaments')
        .update(payload)
        .eq('id', editingId)

      setSubmitting(false)

      if (error) {
        setErrorMsg(`Gagal memperbarui turnamen: ${error.message}`)
        return
      }
    } else {
      const { error } = await supabase.from('tournaments').insert({
        ...payload,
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

  const currentTabIdx = FORM_TABS.findIndex((tab) => tab.key === activeTab)

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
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
              Buat turnamen, lengkapi 5 pilar informasi publikasi, dan atur status pendaftaran.
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition"
          >
            + Buat Turnamen Baru
          </button>
        </div>

        {errorMsg && !showModal && (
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
              const info = parseTournamentPublicInfo(t.public_info)
              return (
                <div
                  key={t.id}
                  className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {info.poster_url && (
                      <div className="h-36 w-full bg-slate-900 overflow-hidden border-b border-slate-700">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={info.poster_url}
                          alt={`Poster ${t.title}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-6 pb-4">
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <h3 className="text-lg font-bold text-white">{t.title}</h3>
                        <span
                          className={`shrink-0 text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_STYLE[currentStatus]}`}
                        >
                          {STATUS_LABEL[currentStatus]}
                        </span>
                      </div>
                      <p className="text-slate-400 text-sm mb-4 line-clamp-2">
                        {t.description || 'Tidak ada deskripsi.'}
                      </p>
                      <div className="text-xs text-slate-400 space-y-1">
                        <p>
                          📅 <strong>Tanggal:</strong> {formatDate(t.start_date)} s/d{' '}
                          {formatDate(t.end_date)}
                          {info.daily_start_time ? ` (${info.daily_start_time})` : ''}
                        </p>
                        <p>
                          📍 <strong>Lokasi:</strong> {t.location || 'Belum ditentukan'}
                        </p>
                        {info.total_prize_pool && (
                          <p>
                            🏆 <strong>Total Hadiah:</strong>{' '}
                            <span className="text-amber-400 font-semibold">
                              {info.total_prize_pool}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-2 border-t border-slate-700 px-6 py-4">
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
                      <Link
                        href={`/tournaments/${t.id}`}
                        target="_blank"
                        className="rounded-lg bg-emerald-600/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-600/25 transition"
                      >
                        👁️ Publik
                      </Link>
                      <button
                        type="button"
                        onClick={() => setTvCodesTournament(t)}
                        className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition"
                      >
                        📺 Kode TV ({tvDisplays.filter((d) => d.tournament_id === t.id && d.is_active).length})
                      </button>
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
                        Edit & Info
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

        {/* Modal Buat / Edit Turnamen dengan 5 Tab Informasi Publikasi */}
        {showModal && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
            <div className="bg-slate-800 rounded-2xl max-w-3xl w-full border border-slate-700 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
              {/* Header Modal + 5 Tabs */}
              <div className="px-5 pt-5 pb-3 border-b border-slate-700 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-white">
                      {editingId ? 'Edit Turnamen & Info Publikasi' : 'Buat Turnamen Baru'}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Lengkapi 5 bagian informasi agar calon peserta, penonton, dan sponsor mendapat
                      gambaran utuh.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-600"
                  >
                    ✕
                  </button>
                </div>

                {/* Tab Bar 5 Pilar */}
                <div className="flex overflow-x-auto gap-1.5 pb-1">
                  {FORM_TABS.map((tab) => {
                    const active = activeTab === tab.key
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key)}
                        className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${
                          active
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-slate-900/70 text-slate-300 border border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        {tab.shortLabel}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Form Body */}
              <form
                onSubmit={handleSaveTournament}
                className="flex flex-col flex-1 overflow-hidden"
              >
                <div className="p-5 overflow-y-auto flex-1 space-y-4">
                  {errorMsg && (
                    <div className="rounded-lg bg-red-500/10 p-3 text-xs text-red-400 border border-red-500/20">
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex items-center justify-between border-b border-slate-700/70 pb-2">
                    <h3 className="text-sm font-bold text-indigo-300">
                      {FORM_TABS[currentTabIdx]?.fullTitle}
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      Bagian {currentTabIdx + 1} dari {FORM_TABS.length}
                    </span>
                  </div>

                  {/* TAB 1: IDENTITAS & WAKTU PELAKSANAAN */}
                  {activeTab === 'identity' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Nama Turnamen <span className="text-red-400">*</span>
                          </label>
                          <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="Contoh: Kejurkab Bulutangkis Pohuwato 2026"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Status Turnamen
                          </label>
                          <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value as TournamentStatus)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          >
                            <option value="draft">Akan Datang (Draft)</option>
                            <option value="registration">Pendaftaran Dibuka</option>
                            <option value="ongoing">Sedang Berlangsung</option>
                            <option value="completed">Selesai</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Deskripsi / Sambutan Singkat Turnamen
                        </label>
                        <textarea
                          rows={2}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          placeholder="Contoh: Kejuaraan bulutangkis resmi PBSI Pohuwato dalam rangka memperingati..."
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Tanggal Mulai <span className="text-red-400">*</span>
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
                            Tanggal Final / Selesai <span className="text-red-400">*</span>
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
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Jam Mulai Pertandingan Harian
                          </label>
                          <input
                            type="text"
                            value={publicInfo.daily_start_time}
                            onChange={(e) => updateInfo('daily_start_time', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="Contoh: 08:00 WITA s/d Selesai"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Nama GOR / Lokasi (Venue)
                          </label>
                          <input
                            type="text"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="Contoh: Panua Badminton Hall"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Tautan Google Maps
                          </label>
                          <input
                            type="url"
                            value={publicInfo.google_maps_url}
                            onChange={(e) => updateInfo('google_maps_url', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="https://maps.google.com/..."
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Alamat Lengkap Venue
                        </label>
                        <input
                          type="text"
                          value={publicInfo.venue_address}
                          onChange={(e) => updateInfo('venue_address', e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          placeholder="Contoh: Jl. Trans Sulawesi, Kec. Marisa, Kab. Pohuwato, Gorontalo"
                        />
                      </div>

                      {/* Upload Poster Turnamen */}
                      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-white">
                              Poster / Banner Turnamen (Opsional)
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Tampil di beranda utama & halaman detail turnamen. Otomatis diperkecil
                              dengan rasio asli.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition">
                              {uploadingAsset === 'poster' ? 'Mengunggah...' : '📤 Upload Poster'}
                              <input
                                type="file"
                                accept="image/*"
                                disabled={uploadingAsset !== null}
                                onChange={(e) => {
                                  void handleUploadAsset(e.target.files?.[0], 'poster')
                                  e.target.value = ''
                                }}
                                className="hidden"
                              />
                            </label>
                            {publicInfo.poster_url && (
                              <button
                                type="button"
                                onClick={() => updateInfo('poster_url', '')}
                                className="rounded-lg bg-red-600/15 border border-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-red-400"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                        {publicInfo.poster_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={publicInfo.poster_url}
                            alt="Preview Poster"
                            className="max-h-48 rounded-lg border border-slate-700 object-contain"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: KATEGORI & SISTEM PERTANDINGAN */}
                  {activeTab === 'categories' && (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5 text-xs text-indigo-300">
                        <strong>Info Otomatis:</strong> Seluruh kategori resmi (biaya, format gugur/grup,
                        kuota) yang Anda tambahkan pada menu <strong>Kelola Kategori</strong> akan
                        otomatis tampil di halaman publik turnamen ini. Gunakan kolom di bawah untuk
                        menambahkan ringkasan nomor, kelompok umur/level, dan aturan skor.
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Nomor yang Dipertandingkan (Ringkasan Publikasi)
                        </label>
                        <textarea
                          rows={2}
                          value={publicInfo.events_summary}
                          onChange={(e) => updateInfo('events_summary', e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          placeholder="Contoh: Tunggal Putra/Putri, Ganda Putra/Putri, Ganda Campuran, Beregu PB"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Kelompok Umur / Tingkat Kemampuan
                        </label>
                        <textarea
                          rows={3}
                          value={publicInfo.age_and_level}
                          onChange={(e) => updateInfo('age_and_level', e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          placeholder="Contoh: Usia Dini (U-11), Anak (U-13), Pemula (U-15), Remaja (U-17), Taruna (U-19), Dewasa Lokal (Madya), Open / Pro"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Sistem Pertandingan & Sistem Skor
                        </label>
                        <textarea
                          rows={3}
                          value={publicInfo.match_system_and_scoring}
                          onChange={(e) => updateInfo('match_system_and_scoring', e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          placeholder="Contoh: Sistem gugur (knock-out) / setengah kompetisi fase grup. Skor Rally Point 3×21 (deuce maks 30) sesuai regulasi BWF/PBSI."
                        />
                      </div>
                    </div>
                  )}

                  {/* TAB 3: INFORMASI PENDAFTARAN */}
                  {activeTab === 'registration' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Batas Waktu Pendaftaran (Deadline)
                          </label>
                          <input
                            type="date"
                            value={publicInfo.registration_deadline}
                            onChange={(e) => updateInfo('registration_deadline', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Batas Kuota Peserta / Pasangan
                          </label>
                          <input
                            type="text"
                            value={publicInfo.quota_note}
                            onChange={(e) => updateInfo('quota_note', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="Contoh: Maksimal 64 pasangan per kategori (tutup jika kuota penuh)"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Rincian Biaya Pendaftaran
                        </label>
                        <textarea
                          rows={2}
                          value={publicInfo.registration_fee_note}
                          onChange={(e) => updateInfo('registration_fee_note', e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          placeholder="Contoh: Tunggal Rp 100.000/atlet • Ganda Rp 200.000/pasangan • Beregu Rp 500.000/tim"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Metode Pembayaran (Nomor Rekening / Bank / E-Wallet)
                        </label>
                        <textarea
                          rows={2}
                          value={publicInfo.bank_account_info}
                          onChange={(e) => updateInfo('bank_account_info', e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          placeholder="Contoh: Bank BRI 1234-01-000123-53-1 a.n. Panitia PBSI Pohuwato (Konfirmasi bukti transfer ke WA panitia)"
                        />
                      </div>

                      {/* Upload QRIS */}
                      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-white">
                              Gambar QRIS Pembayaran (Opsional)
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Peserta dapat langsung memindai QRIS dari halaman info turnamen.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition">
                              {uploadingAsset === 'qris' ? 'Mengunggah...' : '📤 Upload QRIS'}
                              <input
                                type="file"
                                accept="image/*"
                                disabled={uploadingAsset !== null}
                                onChange={(e) => {
                                  void handleUploadAsset(e.target.files?.[0], 'qris')
                                  e.target.value = ''
                                }}
                                className="hidden"
                              />
                            </label>
                            {publicInfo.qris_image_url && (
                              <button
                                type="button"
                                onClick={() => updateInfo('qris_image_url', '')}
                                className="rounded-lg bg-red-600/15 border border-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-red-400"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                        {publicInfo.qris_image_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={publicInfo.qris_image_url}
                            alt="Preview QRIS"
                            className="max-h-44 rounded-lg border border-slate-700 bg-white p-1 object-contain"
                          />
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Syarat Peserta (Usia / Domisili / Status Atlet)
                        </label>
                        <textarea
                          rows={3}
                          value={publicInfo.participant_requirements}
                          onChange={(e) => updateInfo('participant_requirements', e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                          placeholder="Contoh:&#10;- Kategori Lokal wajib ber-KTP / domisili Kab. Pohuwato&#10;- Wajib melampirkan ID PBSI atau NIK valid&#10;- Kategori Lokal tidak diperkenankan untuk atlet Pelatnas/Pelatda aktif"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Cara Daftar (Alur Pendaftaran)
                          </label>
                          <textarea
                            rows={2}
                            value={publicInfo.registration_guide}
                            onChange={(e) => updateInfo('registration_guide', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="Contoh: Daftar mandiri lewat akun PB/Atlet di aplikasi ini, lalu lakukan pembayaran dan tunggu verifikasi admin."
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Tautan Formulir Tambahan (Opsional)
                          </label>
                          <input
                            type="url"
                            value={publicInfo.external_registration_url}
                            onChange={(e) =>
                              updateInfo('external_registration_url', e.target.value)
                            }
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="https://forms.gle/... (kosongkan jika full di aplikasi ini)"
                          />
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
                        <p className="text-xs font-semibold text-white">
                          Narahubung / Contact Person Panitia (Tombol WhatsApp Otomatis)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={publicInfo.contact_person_1_name}
                            onChange={(e) => updateInfo('contact_person_1_name', e.target.value)}
                            placeholder="Nama Narahubung 1 (mis. Pak Asram)"
                            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                          />
                          <input
                            type="tel"
                            value={publicInfo.contact_person_1_phone}
                            onChange={(e) => updateInfo('contact_person_1_phone', e.target.value)}
                            placeholder="Nomor WA 1 (mis. 081234567890)"
                            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={publicInfo.contact_person_2_name}
                            onChange={(e) => updateInfo('contact_person_2_name', e.target.value)}
                            placeholder="Nama Narahubung 2 (Opsional)"
                            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                          />
                          <input
                            type="tel"
                            value={publicInfo.contact_person_2_phone}
                            onChange={(e) => updateInfo('contact_person_2_phone', e.target.value)}
                            placeholder="Nomor WA 2 (Opsional)"
                            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: TEKNIS & HADIAH */}
                  {activeTab === 'technical' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Jadwal Technical Meeting (TM) & Drawing
                          </label>
                          <input
                            type="text"
                            value={publicInfo.tm_schedule}
                            onChange={(e) => updateInfo('tm_schedule', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="Contoh: Rabu, 1 Juli 2026 • Pukul 15:00 WITA"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Lokasi Technical Meeting (TM)
                          </label>
                          <input
                            type="text"
                            value={publicInfo.tm_location}
                            onChange={(e) => updateInfo('tm_location', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                            placeholder="Contoh: Aula Panua Badminton Hall / Live Zoom"
                          />
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
                        <p className="text-xs font-semibold text-amber-400">
                          🏆 Total & Rincian Hadiah
                        </p>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Total Hadiah (Prize Pool)
                          </label>
                          <input
                            type="text"
                            value={publicInfo.total_prize_pool}
                            onChange={(e) => updateInfo('total_prize_pool', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                            placeholder="Contoh: Total Hadiah Rp 25.000.000 + Trofi & Medali"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                              🥇 Juara 1
                            </label>
                            <input
                              type="text"
                              value={publicInfo.prize_champion_1}
                              onChange={(e) => updateInfo('prize_champion_1', e.target.value)}
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                              placeholder="Mis. Rp 5.000.000"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                              🥈 Juara 2
                            </label>
                            <input
                              type="text"
                              value={publicInfo.prize_champion_2}
                              onChange={(e) => updateInfo('prize_champion_2', e.target.value)}
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                              placeholder="Mis. Rp 3.000.000"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                              🥉 Juara 3 Bersama
                            </label>
                            <input
                              type="text"
                              value={publicInfo.prize_champion_3}
                              onChange={(e) => updateInfo('prize_champion_3', e.target.value)}
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                              placeholder="Mis. @ Rp 1.500.000"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-400 mb-1">
                            Kelengkapan Hadiah Lainnya (Trofi / Medali / Piagam / Catatan per Kategori)
                          </label>
                          <textarea
                            rows={2}
                            value={publicInfo.prize_extras}
                            onChange={(e) => updateInfo('prize_extras', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                            placeholder="Contoh: Seluruh juara memperoleh Trofi, Medali, dan Piagam resmi PBSI."
                          />
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
                        <p className="text-xs font-semibold text-indigo-300">
                          🏸 Shuttlecock Resmi Turnamen
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                              Merek Shuttlecock
                            </label>
                            <input
                              type="text"
                              value={publicInfo.shuttlecock_brand}
                              onChange={(e) => updateInfo('shuttlecock_brand', e.target.value)}
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                              placeholder="Contoh: JP Gold / Yonex AS-30 / Samuray"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                              Kebijakan Biaya Shuttlecock
                            </label>
                            <select
                              value={publicInfo.shuttlecock_policy}
                              onChange={(e) =>
                                updateInfo(
                                  'shuttlecock_policy',
                                  e.target.value as ShuttlecockPolicy
                                )
                              }
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                            >
                              <option value="included">Sudah termasuk biaya pendaftaran</option>
                              <option value="separate">Dibayar terpisah per pertandingan</option>
                              <option value="custom">Sesuai ketentuan panitia (lihat catatan)</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-400 mb-1">
                            Catatan Shuttlecock (Opsional)
                          </label>
                          <input
                            type="text"
                            value={publicInfo.shuttlecock_note}
                            onChange={(e) => updateInfo('shuttlecock_note', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                            placeholder="Contoh: Gratis 2 kok per pertandingan, kelebihan ditanggung bersama pemain."
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 5: INFORMASI TAMBAHAN (PENONTON & UMUM) */}
                  {activeTab === 'spectators' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Harga Tiket Masuk (HTM) Penonton
                          </label>
                          <select
                            value={publicInfo.htm_type}
                            onChange={(e) => {
                              const nextType = e.target.value as HtmType
                              updateInfo('htm_type', nextType)
                              if (
                                nextType === 'free' &&
                                !publicInfo.htm_price_note.trim()
                              ) {
                                updateInfo('htm_price_note', 'Gratis untuk umum')
                              }
                            }}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                          >
                            <option value="free">Gratis (Free Entry)</option>
                            <option value="paid">Berbayar (Tiket Masuk)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Keterangan / Nominal HTM
                          </label>
                          <input
                            type="text"
                            value={publicInfo.htm_price_note}
                            onChange={(e) => updateInfo('htm_price_note', e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                            placeholder={
                              publicInfo.htm_type === 'free'
                                ? 'Gratis untuk umum'
                                : 'Contoh: Rp 10.000/hari • Final Rp 20.000'
                            }
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="block text-xs font-medium text-slate-300">
                          Fasilitas & Hiburan Tersedia (Pilih yang sesuai)
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {FACILITY_PRESETS.map((fac) => {
                            const selected = publicInfo.facilities.includes(fac)
                            return (
                              <button
                                key={fac}
                                type="button"
                                onClick={() => toggleFacility(fac)}
                                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition border ${
                                  selected
                                    ? 'bg-indigo-600 text-white border-indigo-500'
                                    : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:bg-slate-700'
                                }`}
                              >
                                {selected ? '✓ ' : '+ '}
                                {fac}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Keterangan Fasilitas & Hiburan Tambahan
                        </label>
                        <textarea
                          rows={2}
                          value={publicInfo.facilities_note}
                          onChange={(e) => updateInfo('facilities_note', e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                          placeholder="Contoh: Tersedia 10 stan kuliner UMKM, area parkir mobil/motor gratis, dan doorprize penonton di hari Final."
                        />
                      </div>

                      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
                        <p className="text-xs font-semibold text-emerald-400">
                          📺 Siaran Langsung (Live Streaming Media Sosial)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                              Nama Channel / Platform
                            </label>
                            <input
                              type="text"
                              value={publicInfo.live_stream_platform}
                              onChange={(e) =>
                                updateInfo('live_stream_platform', e.target.value)
                              }
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                              placeholder="Contoh: YouTube PBSI Pohuwato / TikTok Live"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                              Tautan Live Streaming (URL)
                            </label>
                            <input
                              type="url"
                              value={publicInfo.live_stream_url}
                              onChange={(e) => updateInfo('live_stream_url', e.target.value)}
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                              placeholder="https://youtube.com/@..."
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Modal: Navigasi Tab + Simpan */}
                <div className="px-5 py-3.5 border-t border-slate-700 bg-slate-900/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentTabIdx <= 0}
                      onClick={() => setActiveTab(FORM_TABS[currentTabIdx - 1].key)}
                      className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition disabled:opacity-40"
                    >
                      ← Sebelumnya
                    </button>
                    <button
                      type="button"
                      disabled={currentTabIdx >= FORM_TABS.length - 1}
                      onClick={() => setActiveTab(FORM_TABS[currentTabIdx + 1].key)}
                      className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition disabled:opacity-40"
                    >
                      Berikutnya →
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="rounded-lg bg-slate-700 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-300 hover:bg-slate-600 transition"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || uploadingAsset !== null}
                      className="rounded-lg bg-indigo-600 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                    >
                      {submitting ? 'Menyimpan...' : '💾 Simpan Turnamen'}
                    </button>
                  </div>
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
                    Belum ada akun ber-role <strong>Admin Turnamen</strong>. Ubah role pengguna di
                    menu <strong>Kelola Pengguna & Role</strong> terlebih dahulu.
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
                          <span className="flex-1 truncate">{adm.full_name}</span>
                          {(adm.role === 'tournament_admin' ||
                            (adm.roles ?? []).includes('tournament_admin')) && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
                              Admin Turnamen
                            </span>
                          )}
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
        {tvCodesTournament && (
          <ManageTvCodesModal
            tournament={tvCodesTournament}
            onClose={() => setTvCodesTournament(null)}
            onChanged={refresh}
          />
        )}
        <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      </div>
    </div>
  )
}
