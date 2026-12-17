'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { Tables } from '@/utils/database.types'
import { resizeAndCropSquareImage } from '@/utils/imageUpload'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'

type ClubStatus = 'active' | 'pending' | 'inactive'

const CLUB_STATUS_BADGE: Record<ClubStatus, { label: string; style: string }> = {
  active: {
    label: 'Aktif',
    style: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  pending: {
    label: 'Menunggu',
    style: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  },
  inactive: {
    label: 'Nonaktif',
    style: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300 border-slate-500/30',
  },
}

async function fetchClubsBundle(supabase: ReturnType<typeof createClient>) {
  const [clubsRes, athletesRes, pbAdminsRes] = await Promise.all([
    supabase.from('clubs').select('*').order('name', { ascending: true }),
    supabase.from('athletes').select('id, club_id, club_name'),
    supabase
      .from('profiles')
      .select('id, full_name, phone, club_name, club_id, account_status')
      .contains('roles', ['club_admin'])
      .order('full_name', { ascending: true }),
  ])
  return { clubsRes, athletesRes, pbAdminsRes }
}

export default function ManageClubsClient({ userId }: { userId: string }) {
  const [clubs, setClubs] = useState<Tables<'clubs'>[]>([])
  const [athletesLite, setAthletesLite] = useState<
    { id: string; club_id: string | null; club_name: string | null }[]
  >([])
  const [pbAdmins, setPbAdmins] = useState<
    {
      id: string
      full_name: string
      phone: string | null
      club_name: string | null
      club_id: string | null
      account_status: string
    }[]
  >([])

  const [search, setSearch] = useState('')
  const [scopeFilter, setScopeFilter] = useState<
    'all' | 'pohuwato_member' | 'pohuwato_non_member' | 'external_guest'
  >('all')
  const [statusFilter, setStatusFilter] = useState<'all' | ClubStatus>('all')
  const [linkFilter, setLinkFilter] = useState<'all' | 'linked' | 'unlinked'>('all')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)

  // Modal Tambah / Edit PB
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [pbsiId, setPbsiId] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [status, setStatus] = useState<ClubStatus>('active')
  const [clubScope, setClubScope] = useState<
    'pohuwato_member' | 'pohuwato_non_member' | 'external_guest'
  >('pohuwato_member')
  const [originRegion, setOriginRegion] = useState('Kab. Pohuwato')
  const [adminUserId, setAdminUserId] = useState('')
  const [chairpersonName, setChairpersonName] = useState('')
  const [secretaryName, setSecretaryName] = useState('')
  const [treasurerName, setTreasurerName] = useState('')
  const [headCoachName, setHeadCoachName] = useState('')
  const [officialName, setOfficialName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [district, setDistrict] = useState('')
  const [address, setAddress] = useState('')
  const [skNumber, setSkNumber] = useState('')

  // Modal Gabungkan PB Duplikat
  const [mergeSource, setMergeSource] = useState<Tables<'clubs'> | null>(null)
  const [mergeTargetId, setMergeTargetId] = useState('')

  const router = useRouter()
  const supabase = createClient()

  const applyBundle = useCallback((res: Awaited<ReturnType<typeof fetchClubsBundle>>) => {
    if (res.clubsRes.error) {
      setErrorMsg(`Gagal memuat daftar PB: ${res.clubsRes.error.message}`)
    } else {
      setClubs(res.clubsRes.data ?? [])
      setAthletesLite(res.athletesRes.data ?? [])
      setPbAdmins(res.pbAdminsRes.data ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void fetchClubsBundle(supabase).then((res) => {
      if (active) applyBundle(res)
    })
    return () => {
      active = false
    }
  }, [supabase, applyBundle])

  const refresh = () => {
    void fetchClubsBundle(supabase).then(applyBundle)
  }

  const pbAdminsById = useMemo(
    () => new Map(pbAdmins.map((a) => [a.id, a])),
    [pbAdmins]
  )

  const athleteCountByClubId = useMemo(() => {
    const map = new Map<string, number>()
    for (const a of athletesLite) {
      if (!a.club_id) continue
      map.set(a.club_id, (map.get(a.club_id) ?? 0) + 1)
    }
    return map
  }, [athletesLite])

  const openCreateModal = () => {
    setEditingId(null)
    setName('')
    setPbsiId('')
    setLogoUrl('')
    setStatus('active')
    setClubScope('pohuwato_member')
    setOriginRegion('Kab. Pohuwato')
    setAdminUserId('')
    setChairpersonName('')
    setSecretaryName('')
    setTreasurerName('')
    setHeadCoachName('')
    setOfficialName('')
    setPhone('')
    setEmail('')
    setDistrict('')
    setAddress('')
    setSkNumber('')
    setErrorMsg('')
    setShowModal(true)
  }

  const openEditModal = (c: Tables<'clubs'>) => {
    setEditingId(c.id)
    setName(c.name)
    setPbsiId(c.pbsi_id ?? '')
    setLogoUrl(c.logo_url ?? '')
    setStatus((c.status === 'pending' || c.status === 'inactive' ? c.status : 'active') as ClubStatus)
    setClubScope(
      c.club_scope === 'external_guest'
        ? 'external_guest'
        : c.club_scope === 'pohuwato_non_member'
          ? 'pohuwato_non_member'
          : 'pohuwato_member'
    )
    setOriginRegion(c.origin_region ?? (c.club_scope === 'external_guest' ? '' : 'Kab. Pohuwato'))
    setAdminUserId(c.admin_user_id ?? '')
    setChairpersonName(c.chairperson_name ?? '')
    setSecretaryName(c.secretary_name ?? '')
    setTreasurerName(c.treasurer_name ?? '')
    setHeadCoachName(c.head_coach_name ?? '')
    setOfficialName(c.official_name ?? '')
    setPhone(c.phone ?? '')
    setEmail(c.email ?? '')
    setDistrict(c.district ?? '')
    setAddress(c.address ?? '')
    setSkNumber(c.sk_number ?? '')
    setErrorMsg('')
    setShowModal(true)
  }

  const handleUploadLogo = async (file: File) => {
    setUploadingLogo(true)
    setErrorMsg('')
    try {
      const processed = await resizeAndCropSquareImage(file, 512, 0.88)
      const path = `clubs/logo-${crypto.randomUUID()}.webp`
      const { error: upErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, processed, { upsert: true, contentType: 'image/webp' })
      if (upErr) throw new Error(upErr.message)
      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      setLogoUrl(data.publicUrl)
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Gagal unggah logo: ${err.message}` : 'Gagal unggah logo.')
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleSaveClub = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setErrorMsg('Nama PB wajib diisi.')
      return
    }
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    const payload = {
      name: name.trim(),
      pbsi_id: pbsiId.trim() || null,
      logo_url: logoUrl.trim() || null,
      status,
      club_scope: clubScope,
      origin_region:
        originRegion.trim() ||
        (clubScope === 'pohuwato_member' ? 'Kab. Pohuwato' : 'Luar Pohuwato'),
      admin_user_id: adminUserId || null,
      chairperson_name: chairpersonName.trim() || null,
      secretary_name: secretaryName.trim() || null,
      treasurer_name: treasurerName.trim() || null,
      head_coach_name: headCoachName.trim() || null,
      official_name: officialName.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      district: district.trim() || null,
      address: address.trim() || null,
      sk_number: skNumber.trim() || null,
      updated_at: new Date().toISOString(),
    }

    const { error } = editingId
      ? await supabase.from('clubs').update(payload).eq('id', editingId)
      : await supabase.from('clubs').insert({ ...payload, created_by: userId })

    setBusy(false)

    if (error) {
      setErrorMsg(
        error.code === '23505'
          ? `Nama PB "${name.trim()}" sudah terdaftar. Gunakan menu Gabungkan jika ingin menyatukan PB duplikat.`
          : `Gagal menyimpan data PB: ${error.message}`
      )
      return
    }

    setShowModal(false)
    setSuccessMsg(
      editingId
        ? `Data "${name.trim()}" berhasil diperbarui dan disinkronkan ke seluruh atletnya.`
        : `PB baru "${name.trim()}" berhasil ditambahkan.`
    )
    refresh()
  }

  const handleMergeSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mergeSource || !mergeTargetId) return
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    const { data, error } = await supabase.rpc('admin_merge_clubs', {
      p_source_club_id: mergeSource.id,
      p_target_club_id: mergeTargetId,
    })

    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal menggabungkan PB: ${error.message}`)
      return
    }

    const targetName = clubs.find((c) => c.id === mergeTargetId)?.name ?? 'PB tujuan'
    setMergeSource(null)
    setMergeTargetId('')
    setSuccessMsg(
      `PB "${mergeSource.name}" berhasil digabungkan ke "${targetName}" (${data ?? 0} atlet dipindahkan).`
    )
    refresh()
  }

  const handleDeleteClub = (c: Tables<'clubs'>) => {
    const count = athleteCountByClubId.get(c.id) ?? 0
    setConfirmDialog({
      title: `Hapus ${c.name}?`,
      message:
        count > 0
          ? `PB ini memiliki ${count} atlet terhubung. Menghapus PB tidak akan menghapus data atlet, tetapi tautan PB mereka akan dikosongkan. Gunakan "Gabungkan" jika ingin memindahkan atlet ke PB lain.`
          : 'Data master PB ini akan dihapus dari sistem.',
      confirmLabel: 'Ya, Hapus PB',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('clubs').delete().eq('id', c.id)
        if (error) {
          setErrorMsg(`Gagal menghapus PB: ${error.message}`)
        } else {
          setSuccessMsg(`PB "${c.name}" berhasil dihapus.`)
          refresh()
        }
      },
    })
  }

  const filteredClubs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return clubs.filter((c) => {
      if (scopeFilter !== 'all' && c.club_scope !== scopeFilter) return false
      if (statusFilter !== 'all' && c.status !== statusFilter) return false
      if (linkFilter === 'linked' && !c.admin_user_id) return false
      if (linkFilter === 'unlinked' && c.admin_user_id) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        (c.pbsi_id ?? '').toLowerCase().includes(q) ||
        (c.chairperson_name ?? '').toLowerCase().includes(q) ||
        (c.official_name ?? '').toLowerCase().includes(q) ||
        (c.district ?? '').toLowerCase().includes(q) ||
        (c.origin_region ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q)
      )
    })
  }, [clubs, scopeFilter, statusFilter, linkFilter, search])

  const linkedCount = clubs.filter((c) => Boolean(c.admin_user_id)).length
  const totalLinkedAthletes = athletesLite.filter((a) => Boolean(a.club_id)).length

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
            <h1 className="text-2xl font-bold">Manajemen PB (Master Klub)</h1>
            <p className="text-slate-400 text-sm">
              Kelola seluruh Perkumpulan Bulutangkis (PB), struktur pengurus, tautkan akun Admin PB,
              atau gabungkan PB duplikat hasil import.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition"
          >
            + Tambah PB Baru
          </button>
        </div>

        {/* Statistik Ringkas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400">Total PB Terdaftar</p>
            <p className="text-2xl font-extrabold text-white mt-1">{clubs.length}</p>
          </div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400">Sudah Ada Akun PB</p>
            <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">
              {linkedCount}
            </p>
          </div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400">Belum Ada Akun (Import)</p>
            <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-400 mt-1">
              {clubs.length - linkedCount}
            </p>
          </div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400">Atlet Terhubung ke PB</p>
            <p className="text-2xl font-extrabold text-indigo-400 mt-1">{totalLinkedAthletes}</p>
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
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama PB, ID PBSI, ketua, asal daerah..."
            className="md:col-span-2 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm text-white"
          />
          <select
            value={scopeFilter}
            onChange={(e) =>
              setScopeFilter(
                e.target.value as
                  | 'all'
                  | 'pohuwato_member'
                  | 'pohuwato_non_member'
                  | 'external_guest'
              )
            }
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2.5 text-sm text-white"
          >
            <option value="all">Semua Jenis PB</option>
            <option value="pohuwato_member">🏛️ Anggota PBSI Pohuwato</option>
            <option value="pohuwato_non_member">🏸 Lokal Pohuwato (Non-Anggota)</option>
            <option value="external_guest">✈️ PB Tamu / Luar Daerah</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ClubStatus)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2.5 text-sm text-white"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="pending">Menunggu</option>
            <option value="inactive">Nonaktif</option>
          </select>
          <select
            value={linkFilter}
            onChange={(e) => setLinkFilter(e.target.value as 'all' | 'linked' | 'unlinked')}
            className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2.5 text-sm text-white"
          >
            <option value="all">Semua Tautan Akun</option>
            <option value="linked">Sudah Ada Akun PB</option>
            <option value="unlinked">Belum Ada Akun (Import)</option>
          </select>
        </div>

        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat daftar PB...</p>
        ) : filteredClubs.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Tidak ada PB yang cocok dengan filter atau pencarian.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredClubs.map((c) => {
              const st = (
                c.status === 'pending' || c.status === 'inactive' ? c.status : 'active'
              ) as ClubStatus
              const badge = CLUB_STATUS_BADGE[st]
              const count = athleteCountByClubId.get(c.id) ?? 0
              const linkedAdmin = c.admin_user_id ? pbAdminsById.get(c.admin_user_id) : undefined

              return (
                <div
                  key={c.id}
                  className="bg-slate-800 p-5 rounded-xl border border-slate-700 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {c.logo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={c.logo_url}
                            alt={c.name}
                            className="w-12 h-12 rounded-xl object-cover bg-white border border-slate-600 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-sm font-bold text-indigo-300 shrink-0">
                            {c.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-white truncate">{c.name}</h3>
                          <p className="text-xs text-slate-400 truncate">
                            ID PBSI: {c.pbsi_id || '-'}
                            {c.district ? ` • Kec. ${c.district}` : ''}
                          </p>
                          <span
                            className={`mt-1 inline-block text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                              c.club_scope === 'external_guest'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                : c.club_scope === 'pohuwato_non_member'
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                            }`}
                          >
                            {c.club_scope === 'external_guest'
                              ? `✈️ PB Tamu • ${c.origin_region || 'Luar Daerah'}`
                              : c.club_scope === 'pohuwato_non_member'
                                ? '🏸 Lokal Pohuwato (Non-Anggota)'
                                : '🏛️ Anggota PBSI Pohuwato'}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] px-2.5 py-0.5 rounded-full border font-semibold ${badge.style}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="rounded-lg bg-slate-900/50 border border-slate-700/60 p-3 text-xs text-slate-300 space-y-1">
                      <p>
                        👤 <strong>Ketua PB:</strong> {c.chairperson_name || '-'} •{' '}
                        <strong>Official:</strong> {c.official_name || '-'}
                      </p>
                      <p>
                        📱 <strong>Kontak:</strong> {c.phone || '-'}
                        {c.sk_number ? ` • No. SK: ${c.sk_number}` : ''}
                      </p>
                      <p>
                        🔑 <strong>Akun Login PB:</strong>{' '}
                        {linkedAdmin ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            ✓ {linkedAdmin.full_name}
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">
                            Belum ditautkan (klik Edit untuk menautkan)
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700 pt-3">
                    <Link
                      href={`/dashboard/super-admin/athletes?club=${c.id}`}
                      className="rounded-lg bg-indigo-600/15 border border-indigo-500/30 px-3 py-1.5 text-xs font-semibold text-indigo-400 hover:bg-indigo-600/25 transition"
                    >
                      🏸 {count} Atlet →
                    </Link>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600 transition"
                      >
                        ✏️ Edit
                      </button>
                      {clubs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMergeSource(c)
                            const firstOther = clubs.find((other) => other.id !== c.id)
                            setMergeTargetId(firstOther?.id ?? '')
                            setErrorMsg('')
                          }}
                          className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition"
                        >
                          🔗 Gabungkan
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteClub(c)}
                        className="rounded-lg bg-red-600/15 border border-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/25 transition"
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

        {/* Modal Tambah / Edit PB */}
        {showModal && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-2xl max-w-2xl w-full p-6 border border-slate-700 max-h-[92vh] overflow-y-auto space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {editingId ? 'Edit Data PB & Pengurus' : 'Tambah PB Baru'}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Perubahan nama PB atau tautan akun Admin PB otomatis disinkronkan ke seluruh
                    atlet PB ini.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveClub} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Nama Resmi PB *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      placeholder="Contoh: PB Panua"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as ClubStatus)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    >
                      <option value="active">Aktif</option>
                      <option value="pending">Menunggu Verifikasi</option>
                      <option value="inactive">Nonaktif</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Klasifikasi PB
                    </label>
                    <select
                      value={clubScope}
                      onChange={(e) => {
                        const next = e.target.value as
                          | 'pohuwato_member'
                          | 'pohuwato_non_member'
                          | 'external_guest'
                        setClubScope(next)
                        if (next !== 'external_guest' && !originRegion) {
                          setOriginRegion('Kab. Pohuwato')
                        }
                      }}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    >
                      <option value="pohuwato_member">🏛️ Anggota Resmi PBSI Pohuwato</option>
                      <option value="pohuwato_non_member">
                        🏸 PB Lokal Pohuwato (Non-Anggota / Komunitas)
                      </option>
                      <option value="external_guest">✈️ PB Tamu / Luar Daerah (Open)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Asal Daerah (Kab/Kota/Provinsi)
                    </label>
                    <input
                      type="text"
                      value={originRegion}
                      onChange={(e) => setOriginRegion(e.target.value)}
                      placeholder="Contoh: Kab. Pohuwato / Kota Gorontalo"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      ID PBSI PB
                    </label>
                    <input
                      type="text"
                      value={pbsiId}
                      onChange={(e) => setPbsiId(e.target.value)}
                      placeholder="Opsional"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Tautkan ke Akun Admin PB
                    </label>
                    <select
                      value={adminUserId}
                      onChange={(e) => setAdminUserId(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    >
                      <option value="">-- Belum Ditautkan --</option>
                      {pbAdmins.map((adm) => (
                        <option key={adm.id} value={adm.id}>
                          {adm.full_name}
                          {adm.club_name ? ` (${adm.club_name})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Upload Logo PB */}
                <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoUrl}
                        alt="Logo PB"
                        className="w-12 h-12 rounded-xl object-cover bg-white border border-slate-600"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-[11px] text-slate-400">
                        Logo
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-semibold text-white">Logo PB</p>
                      <p className="text-[11px] text-slate-400">Otomatis crop persegi & kompres WebP</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500">
                      {uploadingLogo ? 'Mengunggah...' : '📤 Upload Logo'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingLogo}
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) void handleUploadLogo(f)
                          e.target.value = ''
                        }}
                        className="hidden"
                      />
                    </label>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoUrl('')}
                        className="rounded-lg bg-red-600/15 border border-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-red-400"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>

                {/* Struktur Pengurus PB (siap untuk Portal Pengkab PBSI Fase 2) */}
                <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
                  <p className="text-xs font-bold text-indigo-300 uppercase">
                    Struktur Pengurus & Sekretariat PB
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Ketua PB</label>
                      <input
                        type="text"
                        value={chairpersonName}
                        onChange={(e) => setChairpersonName(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Official / Penanggung Jawab
                      </label>
                      <input
                        type="text"
                        value={officialName}
                        onChange={(e) => setOfficialName(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Sekretaris</label>
                      <input
                        type="text"
                        value={secretaryName}
                        onChange={(e) => setSecretaryName(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Bendahara</label>
                      <input
                        type="text"
                        value={treasurerName}
                        onChange={(e) => setTreasurerName(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Pelatih Kepala
                      </label>
                      <input
                        type="text"
                        value={headCoachName}
                        onChange={(e) => setHeadCoachName(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Nomor SK Pengukuhan PB
                      </label>
                      <input
                        type="text"
                        value={skNumber}
                        onChange={(e) => setSkNumber(e.target.value)}
                        placeholder="Opsional"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        No. WhatsApp / HP
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Email PB</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Kecamatan</label>
                      <input
                        type="text"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        placeholder="Mis. Marisa, Randangan, Patilanggio"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Alamat Sekretariat / GOR Latihan
                      </label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-700">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy || uploadingLogo}
                    className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {busy ? 'Menyimpan...' : 'Simpan Data PB'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Gabungkan PB Duplikat */}
        {mergeSource && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 border border-slate-700 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-white">Gabungkan PB Duplikat</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Seluruh atlet milik <strong>{mergeSource.name}</strong> (
                  {athleteCountByClubId.get(mergeSource.id) ?? 0} atlet) akan dipindahkan ke PB
                  tujuan, lalu <strong>{mergeSource.name}</strong> akan dihapus.
                </p>
              </div>

              <form onSubmit={handleMergeSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Pilih PB Tujuan (Resmi)
                  </label>
                  <select
                    value={mergeTargetId}
                    onChange={(e) => setMergeTargetId(e.target.value)}
                    required
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    {clubs
                      .filter((c) => c.id !== mergeSource.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({athleteCountByClubId.get(c.id) ?? 0} atlet)
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setMergeSource(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !mergeTargetId}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {busy ? 'Menggabungkan...' : '🔗 Gabungkan Sekarang'}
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
