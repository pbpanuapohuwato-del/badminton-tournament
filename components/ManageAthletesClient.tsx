'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { Gender, Tables } from '@/utils/database.types'
import { prepareDocumentUpload, resizeAndCropSquareImage } from '@/utils/imageUpload'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'

async function fetchAthletesBundle(supabase: ReturnType<typeof createClient>) {
  const [athletesRes, clubsRes] = await Promise.all([
    supabase.from('athletes').select('*').order('full_name', { ascending: true }),
    supabase.from('clubs').select('*').order('name', { ascending: true }),
  ])
  return { athletesRes, clubsRes }
}

export default function ManageAthletesClient({
  userId,
  initialClubId = 'all',
}: {
  userId: string
  initialClubId?: string
}) {
  const [athletes, setAthletes] = useState<Tables<'athletes'>[]>([])
  const [clubs, setClubs] = useState<Tables<'clubs'>[]>([])

  const [search, setSearch] = useState('')
  const [clubFilter, setClubFilter] = useState<string>(initialClubId)
  const [genderFilter, setGenderFilter] = useState<'all' | Gender>('all')
  const [completenessFilter, setCompletenessFilter] = useState<
    'all' | 'missing_id' | 'missing_docs' | 'complete'
  >('all')
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table')

  // Bulk selection & move PB
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkTargetClubId, setBulkTargetClubId] = useState('')

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [uploadingField, setUploadingField] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)

  // Modal Detail & Form Tambah / Edit Atlet
  const [detailAthlete, setDetailAthlete] = useState<Tables<'athletes'> | null>(null)
  const [showFormModal, setShowFormModal] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [fullName, setFullName] = useState('')
  const [nickname, setNickname] = useState('')
  const [gender, setGender] = useState<Gender>('M')
  const [birthPlace, setBirthPlace] = useState('')
  const [birthDate, setBirthDate] = useState('2005-01-01')
  const [clubId, setClubId] = useState('')
  const [pbsiId, setPbsiId] = useState('')
  const [nik, setNik] = useState('')
  const [ktpAddress, setKtpAddress] = useState('')
  const [domicileAddress, setDomicileAddress] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [ktpPhotoUrl, setKtpPhotoUrl] = useState('')
  const [domicileDocUrl, setDomicileDocUrl] = useState('')
  const [skDocUrl, setSkDocUrl] = useState('')
  const [otherDocUrl, setOtherDocUrl] = useState('')
  const [otherDocLabel, setOtherDocLabel] = useState('')

  const router = useRouter()
  const supabase = createClient()

  const applyBundle = useCallback((res: Awaited<ReturnType<typeof fetchAthletesBundle>>) => {
    if (res.athletesRes.error) {
      setErrorMsg(`Gagal memuat daftar atlet: ${res.athletesRes.error.message}`)
    } else {
      setAthletes(res.athletesRes.data ?? [])
      setClubs(res.clubsRes.data ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void fetchAthletesBundle(supabase).then((res) => {
      if (active) applyBundle(res)
    })
    return () => {
      active = false
    }
  }, [supabase, applyBundle])

  const refresh = () => {
    void fetchAthletesBundle(supabase).then(applyBundle)
  }

  const clubsById = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs])

  const openForm = (existing?: Tables<'athletes'>) => {
    setErrorMsg('')
    setSuccessMsg('')
    if (existing) {
      setEditingId(existing.id)
      setFullName(existing.full_name)
      setNickname(existing.nickname ?? '')
      setGender(existing.gender)
      setBirthPlace(existing.birth_place ?? '')
      setBirthDate(existing.birth_date)
      setClubId(existing.club_id ?? '')
      setPbsiId(existing.pbsi_id ?? '')
      setNik(existing.nik ?? '')
      setKtpAddress(existing.ktp_address ?? '')
      setDomicileAddress(existing.domicile_address ?? '')
      setPhotoUrl(existing.photo_url ?? '')
      setKtpPhotoUrl(existing.ktp_photo_url ?? '')
      setDomicileDocUrl(existing.domicile_doc_url ?? '')
      setSkDocUrl(existing.sk_doc_url ?? '')
      setOtherDocUrl(existing.other_doc_url ?? '')
      setOtherDocLabel(existing.other_doc_label ?? '')
    } else {
      setEditingId(null)
      setFullName('')
      setNickname('')
      setGender('M')
      setBirthPlace('')
      setBirthDate('2005-01-01')
      setClubId(clubFilter !== 'all' && clubFilter !== 'none' ? clubFilter : '')
      setPbsiId('')
      setNik('')
      setKtpAddress('')
      setDomicileAddress('')
      setPhotoUrl('')
      setKtpPhotoUrl('')
      setDomicileDocUrl('')
      setSkDocUrl('')
      setOtherDocUrl('')
      setOtherDocLabel('')
    }
    setShowFormModal(true)
  }

  const handleUploadFacePhoto = async (file: File) => {
    setUploadingField('photo')
    setErrorMsg('')
    try {
      const processed = await resizeAndCropSquareImage(file, 512, 0.85)
      const path = `${userId}/face-${crypto.randomUUID()}.webp`
      const { error: upErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, processed, { upsert: true, contentType: 'image/webp' })
      if (upErr) throw new Error(upErr.message)
      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      setPhotoUrl(data.publicUrl)
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Gagal unggah foto: ${err.message}` : 'Gagal unggah foto.')
    } finally {
      setUploadingField(null)
    }
  }

  const handleUploadDoc = async (file: File, field: 'ktp' | 'domicile' | 'sk' | 'other') => {
    setUploadingField(field)
    setErrorMsg('')
    try {
      const { file: processed, ext, contentType } = await prepareDocumentUpload(file)
      const path = `${userId}/doc-${field}-${crypto.randomUUID()}.${ext}`
      const { error: upErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, processed, { upsert: true, contentType })
      if (upErr) throw new Error(upErr.message)
      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      if (field === 'ktp') setKtpPhotoUrl(data.publicUrl)
      else if (field === 'domicile') setDomicileDocUrl(data.publicUrl)
      else if (field === 'sk') setSkDocUrl(data.publicUrl)
      else setOtherDocUrl(data.publicUrl)
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? `Gagal unggah berkas: ${err.message}` : 'Gagal unggah berkas.'
      )
    } finally {
      setUploadingField(null)
    }
  }

  const handleSaveAthlete = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingId && !pbsiId.trim() && !nik.trim()) {
      setErrorMsg('Atlet baru wajib mengisi minimal salah satu: ID PBSI atau NIK.')
      return
    }
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    const chosenClub = clubId ? clubsById.get(clubId) : undefined
    const payload = {
      full_name: fullName.trim(),
      nickname: nickname.trim() || null,
      gender,
      birth_place: birthPlace.trim() || null,
      birth_date: birthDate,
      club_id: chosenClub?.id ?? null,
      club_name: chosenClub?.name ?? null,
      club_admin_id: chosenClub?.admin_user_id ?? null,
      pbsi_id: pbsiId.trim() || null,
      nik: nik.trim() || null,
      ktp_address: ktpAddress.trim() || null,
      domicile_address: domicileAddress.trim() || null,
      photo_url: photoUrl.trim() || null,
      ktp_photo_url: ktpPhotoUrl.trim() || null,
      domicile_doc_url: domicileDocUrl.trim() || null,
      sk_doc_url: skDocUrl.trim() || null,
      other_doc_url: otherDocUrl.trim() || null,
      other_doc_label: otherDocLabel.trim() || null,
    }

    const { error } = editingId
      ? await supabase.from('athletes').update(payload).eq('id', editingId)
      : await supabase.from('athletes').insert({ ...payload, created_by: userId })

    setBusy(false)

    if (error) {
      setErrorMsg(
        error.code === '23505'
          ? 'ID PBSI atau NIK tersebut sudah digunakan oleh atlet lain!'
          : `Gagal menyimpan atlet: ${error.message}`
      )
      return
    }

    setShowFormModal(false)
    setSuccessMsg(`Data atlet "${fullName.trim()}" berhasil disimpan.`)
    refresh()
  }

  const handleDeleteAthlete = (a: Tables<'athletes'>) => {
    setConfirmDialog({
      title: `Hapus Atlet "${a.full_name}"?`,
      message:
        'Data atlet beserta pendaftaran turnamen yang terhubung dengan atlet ini akan dihapus permanen.',
      confirmLabel: 'Ya, Hapus Atlet',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('athletes').delete().eq('id', a.id)
        if (error) {
          setErrorMsg(`Gagal menghapus atlet: ${error.message}`)
        } else {
          setSelectedIds((prev) => prev.filter((id) => id !== a.id))
          setSuccessMsg(`Atlet "${a.full_name}" berhasil dihapus.`)
          refresh()
        }
      },
    })
  }

  const handleBulkMoveClub = async () => {
    if (selectedIds.length === 0 || !bulkTargetClubId) return
    const targetClub = clubsById.get(bulkTargetClubId)
    if (!targetClub) return

    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    const { error } = await supabase
      .from('athletes')
      .update({
        club_id: targetClub.id,
        club_name: targetClub.name,
        club_admin_id: targetClub.admin_user_id ?? null,
      })
      .in('id', selectedIds)

    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal memindahkan atlet: ${error.message}`)
      return
    }

    setSuccessMsg(
      `${selectedIds.length} atlet berhasil dipindahkan ke "${targetClub.name}".`
    )
    setSelectedIds([])
    setBulkTargetClubId('')
    refresh()
  }

  const filteredAthletes = useMemo(() => {
    const q = search.trim().toLowerCase()
    return athletes.filter((a) => {
      if (clubFilter === 'none' && a.club_id) return false
      if (clubFilter !== 'all' && clubFilter !== 'none' && a.club_id !== clubFilter) return false
      if (genderFilter !== 'all' && a.gender !== genderFilter) return false
      if (completenessFilter === 'missing_id' && (a.pbsi_id || a.nik)) return false
      if (completenessFilter === 'missing_docs' && a.photo_url && a.ktp_photo_url) return false
      if (completenessFilter === 'complete' && !(a.photo_url && a.ktp_photo_url && (a.pbsi_id || a.nik))) {
        return false
      }
      if (!q) return true
      return (
        a.full_name.toLowerCase().includes(q) ||
        (a.nickname ?? '').toLowerCase().includes(q) ||
        (a.pbsi_id ?? '').toLowerCase().includes(q) ||
        (a.nik ?? '').toLowerCase().includes(q) ||
        (a.club_name ?? '').toLowerCase().includes(q)
      )
    })
  }, [athletes, clubFilter, genderFilter, completenessFilter, search])

  const allVisibleSelected =
    filteredAthletes.length > 0 && filteredAthletes.every((a) => selectedIds.includes(a.id))

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredAthletes.map((a) => a.id))
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)))
    } else {
      const merged = new Set([...selectedIds, ...filteredAthletes.map((a) => a.id)])
      setSelectedIds(Array.from(merged))
    }
  }

  const maleCount = athletes.filter((a) => a.gender === 'M').length
  const femaleCount = athletes.filter((a) => a.gender === 'F').length
  const missingIdCount = athletes.filter((a) => !a.pbsi_id && !a.nik).length

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-4 bg-slate-800 p-6 rounded-xl border border-slate-700">
          <div>
            <button
              onClick={() => router.push('/dashboard/super-admin')}
              className="text-xs text-indigo-400 hover:underline mb-1 inline-block"
            >
              ← Kembali ke Dashboard
            </button>
            <h1 className="text-2xl font-bold">Manajemen Atlet (Master Data)</h1>
            <p className="text-slate-400 text-sm">
              Kelola seluruh atlet di sistem (termasuk hasil import Excel), lengkapi identitas &
              berkas, pindahkan PB massal, atau hapus duplikat.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openForm()}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition"
          >
            + Tambah Atlet
          </button>
        </div>

        {/* Statistik Ringkas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400">Total Atlet</p>
            <p className="text-2xl font-extrabold text-white mt-1">{athletes.length}</p>
          </div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400">Atlet Putra (M)</p>
            <p className="text-2xl font-extrabold text-indigo-400 mt-1">{maleCount}</p>
          </div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400">Atlet Putri (F)</p>
            <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">
              {femaleCount}
            </p>
          </div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400">Belum Ada ID PBSI / NIK</p>
            <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-400 mt-1">
              {missingIdCount}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
            {successMsg}
          </div>
        )}

        {/* Filter & Pencarian */}
        <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, panggilan, PBSI, NIK..."
              className="lg:col-span-2 rounded-lg bg-slate-900 border border-slate-700 px-3.5 py-2 text-xs text-white"
            />
            <select
              value={clubFilter}
              onChange={(e) => setClubFilter(e.target.value)}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="all">Semua PB ({clubs.length})</option>
              <option value="none">Tanpa PB</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value as 'all' | Gender)}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="all">Semua Gender</option>
              <option value="M">Putra (M)</option>
              <option value="F">Putri (F)</option>
            </select>
            <select
              value={completenessFilter}
              onChange={(e) =>
                setCompletenessFilter(
                  e.target.value as 'all' | 'missing_id' | 'missing_docs' | 'complete'
                )
              }
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="all">Semua Kelengkapan</option>
              <option value="missing_id">Belum Ada ID PBSI & NIK</option>
              <option value="missing_docs">Belum Ada Foto / KTP</option>
              <option value="complete">Identitas & Foto/KTP Lengkap</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-700/70">
            <p className="text-xs text-slate-400">
              Menampilkan <strong className="text-white">{filteredAthletes.length}</strong> dari{' '}
              {athletes.length} atlet
            </p>
            <div className="flex rounded-lg bg-slate-900 border border-slate-700 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1 rounded-md font-semibold transition ${
                  viewMode === 'table' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                ☰ Tabel
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1 rounded-md font-semibold transition ${
                  viewMode === 'grid' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                ⊞ Kartu Foto
              </button>
            </div>
          </div>
        </div>

        {/* Bilah Aksi Massal (Pindah PB Massal) */}
        {selectedIds.length > 0 && (
          <div className="rounded-xl bg-indigo-600/15 border border-indigo-500/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-bold text-indigo-300">
              ✓ {selectedIds.length} atlet dipilih
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkTargetClubId}
                onChange={(e) => setBulkTargetClubId(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
              >
                <option value="">-- Pilih PB Tujuan --</option>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !bulkTargetClubId}
                onClick={() => void handleBulkMoveClub()}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                🔀 Pindahkan ke PB Ini
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200"
              >
                Batal Pilih
              </button>
            </div>
          </div>
        )}

        {/* Daftar Atlet (Tabel / Grid) */}
        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat daftar atlet...</p>
        ) : filteredAthletes.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Tidak ada atlet yang cocok dengan filter atau pencarian.
          </div>
        ) : viewMode === 'table' ? (
          <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900/70 border-b border-slate-700 text-slate-400">
                <tr>
                  <th className="px-3 py-3 w-9">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                    />
                  </th>
                  <th className="px-3 py-3">Atlet</th>
                  <th className="px-3 py-3">PB / Klub</th>
                  <th className="px-3 py-3">ID PBSI / NIK</th>
                  <th className="px-3 py-3">L/P & Tgl Lahir</th>
                  <th className="px-3 py-3">Berkas</th>
                  <th className="px-3 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60">
                {filteredAthletes.map((a) => {
                  const checked = selectedIds.includes(a.id)
                  const docCount = [
                    a.photo_url,
                    a.ktp_photo_url,
                    a.domicile_doc_url,
                    a.sk_doc_url,
                    a.other_doc_url,
                  ].filter(Boolean).length

                  return (
                    <tr key={a.id} className="hover:bg-slate-900/40">
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              checked ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          {a.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={a.photo_url}
                              alt={a.full_name}
                              className="w-8 h-8 rounded-full object-cover border border-slate-600 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-indigo-600/20 flex items-center justify-center text-[11px] font-bold text-indigo-300 shrink-0">
                              {a.full_name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-white">{a.full_name}</p>
                            {a.nickname && (
                              <p className="text-[10px] text-slate-400">({a.nickname})</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 font-medium">
                        {a.club_name || <span className="text-slate-500 italic">Tanpa PB</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-300">
                        {a.pbsi_id && <div>PBSI: {a.pbsi_id}</div>}
                        {a.nik && <div>NIK: {a.nik}</div>}
                        {!a.pbsi_id && !a.nik && (
                          <span className="text-amber-700 dark:text-amber-400 font-sans">
                            Belum diisi
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap">
                        {a.gender === 'M' ? 'Putra' : 'Putri'} • {a.birth_date}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                            docCount >= 2
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-slate-700/70 text-slate-300 border-slate-600'
                          }`}
                        >
                          {docCount}/5 berkas
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailAthlete(a)}
                          className="rounded-md bg-indigo-600/20 px-2 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-600/30"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => openForm(a)}
                          className="rounded-md bg-slate-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-600"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAthlete(a)}
                          className="rounded-md bg-red-600/15 px-2 py-1 text-[11px] font-semibold text-red-400 hover:bg-red-600/25"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAthletes.map((a) => (
              <div
                key={a.id}
                className="bg-slate-800 p-4 rounded-xl border border-slate-700 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  {a.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={a.photo_url}
                      alt={a.full_name}
                      className="w-14 h-14 rounded-full object-cover border border-slate-600 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-indigo-600/20 flex items-center justify-center text-lg font-bold text-indigo-300 shrink-0">
                      {a.full_name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate">{a.full_name}</h3>
                    <p className="text-xs text-indigo-300 truncate">
                      {a.club_name || 'Tanpa PB'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {a.gender === 'M' ? 'Putra' : 'Putri'} • {a.birth_date}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-1.5 border-t border-slate-700 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setDetailAthlete(a)}
                    className="rounded-lg bg-indigo-600/20 px-2.5 py-1 text-xs font-semibold text-indigo-300"
                  >
                    Detail
                  </button>
                  <button
                    type="button"
                    onClick={() => openForm(a)}
                    className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAthlete(a)}
                    className="rounded-lg bg-red-600/15 px-2.5 py-1 text-xs font-semibold text-red-400"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal Tambah / Edit Atlet */}
        {showFormModal && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-2xl max-w-xl w-full p-6 border border-slate-700 max-h-[92vh] overflow-y-auto space-y-4">
              <div className="flex items-start justify-between">
                <h2 className="text-lg font-bold text-white">
                  {editingId ? 'Edit Data Atlet' : 'Tambah Atlet Baru'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveAthlete} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">ID PBSI</label>
                    <input
                      type="text"
                      value={pbsiId}
                      onChange={(e) => setPbsiId(e.target.value)}
                      placeholder="Jika ada"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      NIK (Wajib jika tanpa ID PBSI)
                    </label>
                    <input
                      type="text"
                      value={nik}
                      onChange={(e) => setNik(e.target.value)}
                      placeholder="16 digit NIK"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Nama Lengkap *</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Nama Panggilan</label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Jenis Kelamin</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as Gender)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    >
                      <option value="M">Putra (M)</option>
                      <option value="F">Putri (F)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Tempat Lahir</label>
                    <input
                      type="text"
                      value={birthPlace}
                      onChange={(e) => setBirthPlace(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Tanggal Lahir *</label>
                    <input
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">PB / Klub Resmi</label>
                  <select
                    value={clubId}
                    onChange={(e) => setClubId(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="">-- Tanpa PB / Umum --</option>
                    {clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Alamat Sesuai KTP</label>
                  <textarea
                    rows={2}
                    value={ktpAddress}
                    onChange={(e) => setKtpAddress(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Alamat Domisili (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={domicileAddress}
                    onChange={(e) => setDomicileAddress(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                {/* 5 Berkas Dokumen (Kompres Otomatis) */}
                <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3.5 space-y-2.5 text-xs">
                  <p className="font-bold text-indigo-300">📎 Foto & Berkas (Kompres Otomatis)</p>
                  {(
                    [
                      { key: 'photo', label: 'Foto Wajah', url: photoUrl, isFace: true },
                      { key: 'ktp', label: 'Foto KTP', url: ktpPhotoUrl, isFace: false },
                      { key: 'domicile', label: 'Dokumen Domisili', url: domicileDocUrl, isFace: false },
                      { key: 'sk', label: 'Dokumen SK', url: skDocUrl, isFace: false },
                      { key: 'other', label: 'Dokumen Lain', url: otherDocUrl, isFace: false },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-2 last:border-0 last:pb-0"
                    >
                      <span>
                        <strong>{item.label}:</strong>{' '}
                        {item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-400 hover:underline"
                          >
                            ✓ Lihat Berkas
                          </a>
                        ) : (
                          <span className="text-slate-500">Belum diunggah</span>
                        )}
                      </span>
                      <label className="cursor-pointer rounded-lg bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-600">
                        {uploadingField === item.key ? 'Mengompres...' : 'Upload'}
                        <input
                          type="file"
                          accept={item.isFace ? 'image/*' : 'image/*,.pdf'}
                          disabled={uploadingField !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) {
                              if (item.isFace) void handleUploadFacePhoto(f)
                              else void handleUploadDoc(f, item.key)
                            }
                            e.target.value = ''
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  ))}
                  <input
                    type="text"
                    value={otherDocLabel}
                    onChange={(e) => setOtherDocLabel(e.target.value)}
                    placeholder="Keterangan dokumen lain (opsional, mis. Akta Lahir / KK)"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-700">
                  <button
                    type="button"
                    onClick={() => setShowFormModal(false)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy || uploadingField !== null}
                    className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {busy ? 'Menyimpan...' : 'Simpan Atlet'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Detail Lengkap Atlet */}
        {detailAthlete && (
          <div
            onClick={() => setDetailAthlete(null)}
            className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 rounded-2xl max-w-md w-full p-6 border border-slate-700 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center gap-4">
                {detailAthlete.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={detailAthlete.photo_url}
                    alt={detailAthlete.full_name}
                    className="w-16 h-16 rounded-full object-cover border-2 border-indigo-500/40 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-indigo-600/20 flex items-center justify-center text-xl font-bold text-indigo-300 shrink-0">
                    {detailAthlete.full_name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-base font-bold text-white">{detailAthlete.full_name}</h3>
                  {detailAthlete.nickname && (
                    <p className="text-xs text-indigo-300">Panggilan: {detailAthlete.nickname}</p>
                  )}
                  <p className="text-xs text-slate-400">
                    PB: {detailAthlete.club_name || 'Tanpa PB'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/60 border border-slate-700 p-4 text-xs text-slate-300 space-y-1.5">
                <p>
                  <strong>ID PBSI:</strong> {detailAthlete.pbsi_id || '-'}
                </p>
                <p>
                  <strong>NIK:</strong> {detailAthlete.nik || '-'}
                </p>
                <p>
                  <strong>Gender:</strong>{' '}
                  {detailAthlete.gender === 'M' ? 'Putra (M)' : 'Putri (F)'}
                </p>
                <p>
                  <strong>TTL:</strong> {detailAthlete.birth_place || '-'},{' '}
                  {detailAthlete.birth_date}
                </p>
                <p>
                  <strong>Alamat KTP:</strong> {detailAthlete.ktp_address || '-'}
                </p>
                <p>
                  <strong>Alamat Domisili:</strong> {detailAthlete.domicile_address || '-'}
                </p>
                <div className="pt-2 border-t border-slate-700/70 flex flex-wrap gap-2">
                  {detailAthlete.ktp_photo_url && (
                    <a
                      href={detailAthlete.ktp_photo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                    >
                      🪪 Foto KTP
                    </a>
                  )}
                  {detailAthlete.domicile_doc_url && (
                    <a
                      href={detailAthlete.domicile_doc_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                    >
                      📄 Domisili
                    </a>
                  )}
                  {detailAthlete.sk_doc_url && (
                    <a
                      href={detailAthlete.sk_doc_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                    >
                      📜 Dokumen SK
                    </a>
                  )}
                  {detailAthlete.other_doc_url && (
                    <a
                      href={detailAthlete.other_doc_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                    >
                      📎 {detailAthlete.other_doc_label || 'Dokumen Lain'}
                    </a>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailAthlete
                    setDetailAthlete(null)
                    openForm(target)
                  }}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Edit Atlet
                </button>
                <button
                  type="button"
                  onClick={() => setDetailAthlete(null)}
                  className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      </div>
    </div>
  )
}
