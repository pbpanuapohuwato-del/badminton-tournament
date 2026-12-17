'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { AppRole } from '@/utils/database.types'
import { ROLE_META, normalizeAppRoles } from '@/utils/roleMeta'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'

type AdminUserRow = {
  id: string
  email: string | null
  full_name: string
  role: AppRole
  roles: AppRole[]
  phone: string | null
  club_name: string | null
  club_pbsi_id: string | null
  club_logo_url: string | null
  avatar_url: string | null
  account_status: string
  account_verification_note: string | null
  created_at: string
}

const ROLE_OPTIONS: { value: AppRole; label: string; description: string }[] = [
  { value: 'club_admin', label: 'Admin PB', description: 'Kelola atlet PB & daftarkan peserta' },
  { value: 'athlete', label: 'Atlet', description: 'Profil atlet pribadi' },
  { value: 'referee', label: 'Wasit', description: 'Memimpin pertandingan & input skor live' },
  {
    value: 'tournament_admin',
    label: 'Admin Turnamen',
    description: 'Kelola turnamen yang ditugaskan & verifikasi peserta',
  },
  { value: 'super_admin', label: 'Super Admin', description: 'Akses penuh seluruh sistem & pengguna' },
]

const ROLE_BADGE: Record<AppRole, string> = {
  super_admin: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  tournament_admin: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  club_admin: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  referee: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  athlete: 'bg-slate-700 text-slate-300 border-slate-600',
}

async function fetchAdminUsers(supabase: ReturnType<typeof createClient>) {
  return supabase.rpc('admin_list_users')
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  const arr = new Uint32Array(8)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr)
    return Array.from(arr, (v) => chars[v % chars.length]).join('')
  }
  return `PB${Math.floor(100000 + Math.random() * 900000)}`
}

export default function ManageUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | AppRole>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>(
    'all'
  )
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)

  // Modal Edit Akun
  const [editUser, setEditUser] = useState<AdminUserRow | null>(null)
  const [editFullName, setEditFullName] = useState('')
  const [editRole, setEditRole] = useState<AppRole>('club_admin')
  const [editRoles, setEditRoles] = useState<AppRole[]>(['club_admin'])
  const [editPhone, setEditPhone] = useState('')
  const [editClubName, setEditClubName] = useState('')
  const [editClubPbsiId, setEditClubPbsiId] = useState('')
  const [editAccountStatus, setEditAccountStatus] = useState<'pending' | 'approved' | 'rejected'>(
    'approved'
  )
  const [editVerificationNote, setEditVerificationNote] = useState('')

  // Modal Reset Password
  const [resetUser, setResetUser] = useState<AdminUserRow | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [resetSuccessPassword, setResetSuccessPassword] = useState('')
  const [copiedCreds, setCopiedCreds] = useState(false)

  const router = useRouter()
  const supabase = createClient()

  const applyUsers = useCallback((res: Awaited<ReturnType<typeof fetchAdminUsers>>) => {
    if (res.error) {
      setErrorMsg(`Gagal memuat daftar pengguna: ${res.error.message}`)
    } else {
      const normalized = (res.data ?? []).map((u) => ({
        ...u,
        roles: normalizeAppRoles(u.role, u.roles),
      })) as AdminUserRow[]
      setUsers(normalized)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void fetchAdminUsers(supabase).then((res) => {
      if (active) applyUsers(res)
    })
    return () => {
      active = false
    }
  }, [supabase, applyUsers])

  const refresh = () => {
    void fetchAdminUsers(supabase).then(applyUsers)
  }

  const openEditModal = (u: AdminUserRow) => {
    const normalized = normalizeAppRoles(u.role, u.roles)
    setEditUser(u)
    setEditFullName(u.full_name)
    setEditRole(normalized.includes(u.role) ? u.role : normalized[0])
    setEditRoles(normalized)
    setEditPhone(u.phone ?? '')
    setEditClubName(u.club_name ?? '')
    setEditClubPbsiId(u.club_pbsi_id ?? '')
    setEditAccountStatus(
      u.account_status === 'pending' || u.account_status === 'rejected'
        ? u.account_status
        : 'approved'
    )
    setEditVerificationNote(u.account_verification_note ?? '')
    setErrorMsg('')
    setSuccessMsg('')
  }

  const toggleEditRole = (target: AppRole) => {
    setEditRoles((prev) => {
      if (prev.includes(target)) {
        if (prev.length <= 1) return prev // Minimal 1 peran wajib aktif
        const next = prev.filter((r) => r !== target)
        if (editRole === target) {
          setEditRole(next[0])
        }
        return next
      }
      return normalizeAppRoles(editRole, [...prev, target])
    })
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editUser) return
    if (editRoles.length === 0) {
      setErrorMsg('Minimal 1 peran harus dipilih.')
      return
    }
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    const primaryToSave = editRoles.includes(editRole) ? editRole : editRoles[0]

    const { error: rolesError } = await supabase.rpc('admin_set_user_roles', {
      p_user_id: editUser.id,
      p_roles: editRoles,
      p_primary_role: primaryToSave,
    })

    if (rolesError) {
      setBusy(false)
      setErrorMsg(`Gagal memperbarui peran akun: ${rolesError.message}`)
      return
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: editFullName.trim(),
        phone: editPhone.trim() || null,
        club_name: editClubName.trim() || null,
        club_pbsi_id: editClubPbsiId.trim() || null,
        account_status: editAccountStatus,
        account_verification_note:
          editAccountStatus === 'approved' ? null : editVerificationNote.trim() || null,
      })
      .eq('id', editUser.id)

    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal memperbarui akun: ${error.message}`)
      return
    }

    setEditUser(null)
    setSuccessMsg(`Data & peran akun ${editFullName.trim()} berhasil diperbarui.`)
    refresh()
  }

  const handleQuickApprovePb = async (u: AdminUserRow) => {
    setBusy(true)
    setErrorMsg('')
    const { error } = await supabase
      .from('profiles')
      .update({ account_status: 'approved', account_verification_note: null })
      .eq('id', u.id)
    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal menyetujui akun: ${error.message}`)
      return
    }
    setSuccessMsg(`Akun ${u.club_name || u.full_name} disetujui dan kini aktif.`)
    refresh()
  }

  const handleManualResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetUser) return
    if (newPassword.length < 6) {
      setErrorMsg('Password baru minimal 6 karakter.')
      return
    }
    setBusy(true)
    setErrorMsg('')
    setResetSuccessPassword('')

    const { error } = await supabase.rpc('admin_set_user_password', {
      p_user_id: resetUser.id,
      p_new_password: newPassword,
    })

    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal mereset password: ${error.message}`)
      return
    }

    setResetSuccessPassword(newPassword)
    setSuccessMsg(`Password baru untuk ${resetUser.full_name} berhasil diterapkan!`)
  }

  const handleSendResetEmail = async () => {
    if (!resetUser?.email) {
      setErrorMsg('Email pengguna tidak tersedia.')
      return
    }
    setBusy(true)
    setErrorMsg('')
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined
    const { error } = await supabase.auth.resetPasswordForEmail(resetUser.email, { redirectTo })
    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal mengirim email reset: ${error.message}`)
      return
    }
    setSuccessMsg(`Link reset password telah dikirim ke ${resetUser.email}.`)
  }

  const handleDeleteUser = (u: AdminUserRow) => {
    setConfirmDialog({
      title: 'Hapus Akun Pengguna Permanen?',
      message: `Akun "${u.full_name}" (${u.email || u.id}) beserta profil loginnya akan dihapus secara permanen dari sistem.`,
      confirmLabel: 'Ya, Hapus Akun',
      variant: 'danger',
      onConfirm: async () => {
        setBusy(true)
        setErrorMsg('')
        setSuccessMsg('')
        const { error } = await supabase.rpc('admin_delete_user', { p_user_id: u.id })
        setBusy(false)
        if (error) {
          setErrorMsg(`Gagal menghapus akun: ${error.message}`)
        } else {
          setSuccessMsg(`Akun ${u.full_name} berhasil dihapus.`)
          refresh()
        }
      },
    })
  }

  const countByRole = useMemo(() => {
    const counts: Record<string, number> = { all: users.length }
    for (const u of users) {
      for (const r of u.roles) {
        counts[r] = (counts[r] ?? 0) + 1
      }
    }
    return counts
  }, [users])

  const pendingPbCount = useMemo(
    () => users.filter((u) => u.account_status === 'pending').length,
    [users]
  )

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && !u.roles.includes(roleFilter)) return false
      if (statusFilter !== 'all' && u.account_status !== statusFilter) return false
      if (!q) return true
      return (
        u.full_name.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q) ||
        (u.club_name ?? '').toLowerCase().includes(q) ||
        (u.club_pbsi_id ?? '').toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      )
    })
  }, [users, roleFilter, statusFilter, search])

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6 bg-slate-800 p-6 rounded-xl border border-slate-700">
          <div>
            <button
              onClick={() => router.push('/dashboard/super-admin')}
              className="text-xs text-indigo-400 hover:underline mb-1 inline-block"
            >
              ← Kembali ke Dashboard
            </button>
            <h1 className="text-2xl font-bold">Kelola Pengguna & Role</h1>
            <p className="text-slate-400 text-sm">
              Kelompokkan pengguna, verifikasi akun PB, edit data, reset password manual/email, atau
              hapus akun.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <div className="text-slate-400 bg-slate-900/70 px-3 py-2 rounded-lg border border-slate-700">
              Total akun: <strong className="text-white">{users.length}</strong>
            </div>
            {pendingPbCount > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter('pending')}
                className="bg-amber-500/15 border border-amber-500/30 text-amber-300 px-3 py-2 rounded-lg font-semibold"
              >
                ⏳ Menunggu Verifikasi: {pendingPbCount}
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="mb-5 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mb-5 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400 border border-emerald-500/20">
            {successMsg}
          </div>
        )}

        {/* Filter Cepat Kelompok Role */}
        <div className="flex overflow-x-auto gap-2 mb-4 pb-1">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              roleFilter === 'all'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            Semua ({countByRole.all ?? 0})
          </button>
          {ROLE_OPTIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRoleFilter(r.value)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                roleFilter === r.value
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
              }`}
            >
              {r.label} ({countByRole[r.value] ?? 0})
            </button>
          ))}
        </div>

        {/* Pencarian & Filter Status */}
        <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, email, nama PB, ID PBSI, atau nomor WA..."
            className="md:col-span-2 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'pending' | 'approved' | 'rejected')
            }
            className="rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">Semua Status Akun</option>
            <option value="pending">Menunggu Verifikasi ({pendingPbCount})</option>
            <option value="approved">Aktif / Disetujui</option>
            <option value="rejected">Ditolak</option>
          </select>
        </div>

        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat data pengguna...</p>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Tidak ada pengguna yang cocok dengan filter atau pencarian.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredUsers.map((u) => {
              return (
                <div
                  key={u.id}
                  className="bg-slate-800 p-5 rounded-xl border border-slate-700 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {u.club_logo_url || u.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={u.club_logo_url || u.avatar_url || ''}
                        alt={u.full_name}
                        className="w-12 h-12 rounded-xl object-cover bg-white border border-slate-600 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-sm font-bold text-indigo-300 shrink-0">
                        {u.full_name.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-base font-bold text-white truncate mr-1">
                          {u.full_name}
                        </h3>
                        {u.roles.map((r) => (
                          <span
                            key={r}
                            className={`text-[11px] px-2.5 py-0.5 rounded-full border font-medium ${ROLE_BADGE[r]}`}
                            title={r === u.role ? 'Peran Utama' : 'Peran Tambahan'}
                          >
                            {ROLE_META[r].icon} {ROLE_META[r].shortLabel}
                          </span>
                        ))}
                        {u.roles.length > 1 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-500/30 font-semibold">
                            Multi-Role ({u.roles.length})
                          </span>
                        )}
                        {u.account_status !== 'approved' && (
                          <span
                            className={`text-[11px] px-2.5 py-0.5 rounded-full border font-semibold ${
                              u.account_status === 'pending'
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : 'bg-red-500/15 text-red-400 border-red-500/30'
                            }`}
                          >
                            {u.account_status === 'pending' ? '⏳ Menunggu Verifikasi' : '✕ Ditolak'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-400">
                        {u.email && <span>✉️ {u.email}</span>}
                        {u.phone && <span>📱 {u.phone}</span>}
                        {u.club_name && (
                          <span className="text-indigo-300 font-medium">
                            🏢 {u.club_name}
                            {u.club_pbsi_id ? ` (PBSI: ${u.club_pbsi_id})` : ''}
                          </span>
                        )}
                      </div>

                      {u.account_verification_note && (
                        <p className="text-xs text-red-400">
                          Catatan: {u.account_verification_note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {u.account_status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleQuickApprovePb(u)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                      >
                        ✓ Setujui
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600 transition"
                    >
                      ✏️ Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetUser(u)
                        setNewPassword(generateTempPassword())
                        setResetSuccessPassword('')
                        setCopiedCreds(false)
                        setErrorMsg('')
                      }}
                      className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition"
                    >
                      🔑 Reset Password
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteUser(u)}
                      className="rounded-lg bg-red-600/15 border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/25 transition"
                    >
                      🗑️ Hapus
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Modal Edit Akun Pengguna */}
        {editUser && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-2xl max-w-lg w-full p-6 border border-slate-700 max-h-[90vh] overflow-y-auto space-y-4">
              <div>
                <h2 className="text-lg font-bold text-white">Edit Akun Pengguna</h2>
                <p className="text-xs text-slate-400">{editUser.email || editUser.id}</p>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Nama Lengkap / Official *
                  </label>
                  <input
                    type="text"
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    required
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="rounded-xl bg-slate-900/70 border border-slate-700 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-white">
                      Hak Akses / Multi-Role (Bisa pilih lebih dari 1)
                    </label>
                    <span className="text-[11px] font-semibold text-indigo-300">
                      {editRoles.length} peran aktif
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {ROLE_OPTIONS.map((opt) => {
                      const checked = editRoles.includes(opt.value)
                      const meta = ROLE_META[opt.value]
                      return (
                        <label
                          key={opt.value}
                          className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition ${
                            checked
                              ? 'bg-indigo-600/15 border-indigo-500/50'
                              : 'bg-slate-800/50 border-slate-700 hover:border-slate-600'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEditRole(opt.value)}
                            className="mt-0.5 rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-white">
                              {meta.icon} {opt.label}
                            </p>
                            <p className="text-[11px] text-slate-400">{opt.description}</p>
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Peran Utama (Default)
                    </label>
                    <select
                      value={editRoles.includes(editRole) ? editRole : editRoles[0]}
                      onChange={(e) => setEditRole(e.target.value as AppRole)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    >
                      {editRoles.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_META[r].icon} {ROLE_META[r].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Status Verifikasi Akun
                    </label>
                    <select
                      value={editAccountStatus}
                      onChange={(e) =>
                        setEditAccountStatus(
                          e.target.value as 'pending' | 'approved' | 'rejected'
                        )
                      }
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    >
                      <option value="approved">Disetujui / Aktif</option>
                      <option value="pending">Menunggu Verifikasi</option>
                      <option value="rejected">Ditolak</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Nomor HP / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Nama PB / Klub
                    </label>
                    <input
                      type="text"
                      value={editClubName}
                      onChange={(e) => setEditClubName(e.target.value)}
                      placeholder="Contoh: PB Panua"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      ID PBSI PB
                    </label>
                    <input
                      type="text"
                      value={editClubPbsiId}
                      onChange={(e) => setEditClubPbsiId(e.target.value)}
                      placeholder="Opsional"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                {editAccountStatus !== 'approved' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Catatan Verifikator
                    </label>
                    <textarea
                      rows={2}
                      value={editVerificationNote}
                      onChange={(e) => setEditVerificationNote(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-700">
                  <button
                    type="button"
                    onClick={() => setEditUser(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {busy ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Reset Password Manual & Email */}
        {resetUser && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 border border-slate-700 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-white">Reset Password Pengguna</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {resetUser.full_name} • {resetUser.email || '-'}
                </p>
              </div>

              <form onSubmit={handleManualResetPassword} className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300">
                      Atur Password Baru Manual (Min. 6 karakter)
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewPassword(generateTempPassword())}
                      className="text-[11px] font-semibold text-indigo-400 hover:underline"
                    >
                      🎲 Acak Password
                    </button>
                  </div>
                  <input
                    type="text"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                >
                  {busy ? 'Menerapkan...' : '🔑 Terapkan Password Baru Sekarang'}
                </button>
              </form>

              {resetSuccessPassword && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 space-y-2 text-xs">
                  <p className="font-bold text-emerald-400">✓ Password berhasil direset!</p>
                  <p className="text-slate-200 font-mono">
                    Email: {resetUser.email || '-'}
                    <br />
                    Password Baru: <strong>{resetSuccessPassword}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const txt = `Info Login Akun PB:\nEmail: ${resetUser.email || '-'}\nPassword Baru: ${resetSuccessPassword}\n\nSilakan login dan segera ganti password di menu Profil.`
                      void navigator.clipboard.writeText(txt).then(() => setCopiedCreds(true))
                    }}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    {copiedCreds ? '✓ Tersalin ke Clipboard' : '📋 Salin Info Login'}
                  </button>
                </div>
              )}

              <div className="border-t border-slate-700 pt-3 space-y-2">
                <p className="text-[11px] text-slate-400">
                  Atau kirim tautan reset password mandiri ke email terdaftar:
                </p>
                <button
                  type="button"
                  disabled={busy || !resetUser.email}
                  onClick={() => void handleSendResetEmail()}
                  className="w-full rounded-lg bg-slate-700 py-2 text-xs font-semibold text-white hover:bg-slate-600 transition disabled:opacity-50"
                >
                  ✉️ Kirim Link Reset ke {resetUser.email || '(Email tidak ada)'}
                </button>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setResetUser(null)}
                  className="rounded-lg border border-slate-600 px-4 py-1.5 text-xs font-semibold text-slate-300"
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
