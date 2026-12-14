'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { AppRole, Tables } from '@/utils/database.types'

const ROLE_OPTIONS: { value: AppRole; label: string; description: string }[] = [
  { value: 'athlete', label: 'Atlet', description: 'Kelola profil pribadi & daftar mandiri' },
  { value: 'club_admin', label: 'Admin Klub', description: 'Kelola atlet klub & daftarkan regu/peserta' },
  { value: 'referee', label: 'Wasit', description: 'Memimpin pertandingan & input skor live' },
  {
    value: 'tournament_admin',
    label: 'Admin Turnamen',
    description: 'Kelola turnamen yang dibuat, kategori, dan verifikasi peserta',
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

async function fetchProfiles(supabase: ReturnType<typeof createClient>) {
  return supabase.from('profiles').select('*').order('created_at', { ascending: false })
}

export default function ManageUsersPage() {
  const [profiles, setProfiles] = useState<Tables<'profiles'>[]>([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | AppRole>('all')
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const router = useRouter()
  const supabase = createClient()

  const applyProfiles = useCallback((res: Awaited<ReturnType<typeof fetchProfiles>>) => {
    if (res.error) {
      setErrorMsg(`Gagal memuat daftar pengguna: ${res.error.message}`)
    } else {
      setProfiles(res.data ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void fetchProfiles(supabase).then((res) => {
      if (active) applyProfiles(res)
    })
    return () => {
      active = false
    }
  }, [supabase, applyProfiles])

  const handleRoleChange = async (userId: string, nextRole: AppRole) => {
    setUpdatingId(userId)
    setErrorMsg('')
    setSuccessMsg('')

    const { error } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', userId)

    setUpdatingId(null)

    if (error) {
      setErrorMsg(`Gagal mengubah role: ${error.message}`)
      return
    }

    setSuccessMsg('Role pengguna berhasil diperbarui.')
    void fetchProfiles(supabase).then(applyProfiles)
  }

  const handleClubNameSave = async (userId: string, clubName: string) => {
    setUpdatingId(userId)
    setErrorMsg('')
    setSuccessMsg('')

    const { error } = await supabase
      .from('profiles')
      .update({ club_name: clubName.trim() || null })
      .eq('id', userId)

    setUpdatingId(null)

    if (error) {
      setErrorMsg(`Gagal menyimpan nama PB: ${error.message}`)
      return
    }

    setSuccessMsg('Nama PB berhasil diperbarui.')
    void fetchProfiles(supabase).then(applyProfiles)
  }

  const filteredProfiles = profiles.filter((p) => {
    if (roleFilter !== 'all' && p.role !== roleFilter) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      p.full_name.toLowerCase().includes(q) ||
      (p.phone ?? '').toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q)
    )
  })

  return (
    <div className="min-h-screen bg-slate-900 text-white p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-8 bg-slate-800 p-6 rounded-xl border border-slate-700">
          <div>
            <button
              onClick={() => router.push('/dashboard/super-admin')}
              className="text-xs text-indigo-400 hover:underline mb-1 inline-block"
            >
              ← Kembali ke Dashboard
            </button>
            <h1 className="text-2xl font-bold">Kelola Pengguna & Role</h1>
            <p className="text-slate-400 text-sm">
              Tetapkan akses Admin Klub, Admin Turnamen, atau Super Admin tanpa SQL manual.
            </p>
          </div>
          <div className="text-xs text-slate-400 bg-slate-900/70 px-3 py-2 rounded-lg border border-slate-700">
            Total akun terdaftar: <strong className="text-white">{profiles.length}</strong>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mb-6 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400 border border-emerald-500/20">
            {successMsg}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau nomor HP..."
            className="md:col-span-2 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | AppRole)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">Semua Role</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat data pengguna...</p>
        ) : filteredProfiles.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Tidak ada pengguna yang cocok dengan pencarian.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredProfiles.map((p) => {
              const roleMeta = ROLE_OPTIONS.find((r) => r.value === p.role)
              return (
                <div
                  key={p.id}
                  className="bg-slate-800 p-5 rounded-xl border border-slate-700 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="text-base font-bold text-white">{p.full_name}</h3>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${ROLE_BADGE[p.role]}`}
                      >
                        {roleMeta?.label ?? p.role}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {p.phone ? `HP: ${p.phone} • ` : ''}
                      ID: <span className="font-mono text-slate-500">{p.id}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {p.role === 'club_admin' && (
                      <input
                        type="text"
                        defaultValue={p.club_name ?? ''}
                        placeholder="Nama PB (mis. PB Panua)"
                        onBlur={(e) => {
                          if (e.target.value.trim() !== (p.club_name ?? '')) {
                            void handleClubNameSave(p.id, e.target.value)
                          }
                        }}
                        className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    )}
                    <label className="text-xs text-slate-400">Ubah Role:</label>
                    <select
                      value={p.role}
                      disabled={updatingId === p.id}
                      onChange={(e) => void handleRoleChange(p.id, e.target.value as AppRole)}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
