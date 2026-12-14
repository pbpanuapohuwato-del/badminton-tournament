'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { AppRole, Tables } from '@/utils/database.types'
import { resizeAndCropSquareImage } from '@/utils/imageUpload'
import ThemeToggle from '@/components/ThemeToggle'

const ROLE_LABEL: Record<AppRole, string> = {
  super_admin: 'Super Admin',
  tournament_admin: 'Admin Turnamen',
  club_admin: 'Admin Klub',
  referee: 'Wasit',
  athlete: 'Atlet',
}

async function fetchMyProfile(supabase: ReturnType<typeof createClient>, userId: string) {
  return supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
}

export default function ProfileSettingsClient({
  userId,
  email,
  role,
  backHref,
}: {
  userId: string
  email: string
  role: AppRole
  backHref: string
}) {
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [clubName, setClubName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const router = useRouter()
  const supabase = createClient()

  const applyProfile = useCallback(
    (res: Awaited<ReturnType<typeof fetchMyProfile>>) => {
      const p: Tables<'profiles'> | null = res.data
      if (p) {
        setFullName(p.full_name)
        setPhone(p.phone ?? '')
        setClubName(p.club_name ?? '')
        setAvatarUrl(p.avatar_url ?? '')
      }
      setLoading(false)
    },
    []
  )

  useEffect(() => {
    let active = true
    void fetchMyProfile(supabase, userId).then((res) => {
      if (active) applyProfile(res)
    })
    return () => {
      active = false
    }
  }, [supabase, userId, applyProfile])

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      const processed = await resizeAndCropSquareImage(file, 512, 0.85)
      const path = `${userId}/avatar-${crypto.randomUUID()}.webp`
      const { error: uploadErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, processed, { upsert: true, contentType: 'image/webp' })

      if (uploadErr) {
        throw new Error(`Gagal mengunggah foto profil: ${uploadErr.message}`)
      }

      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      const publicUrl = data.publicUrl

      const { error: dbErr } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', userId)

      if (dbErr) {
        throw new Error(`Gagal menyimpan foto profil: ${dbErr.message}`)
      }

      setAvatarUrl(publicUrl)
      setSuccessMsg('Foto profil berhasil diperbarui.')
      router.refresh()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto profil.')
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    setErrorMsg('')
    setSuccessMsg('')

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        club_name: role === 'club_admin' ? clubName.trim() || null : undefined,
      })
      .eq('id', userId)

    setSavingProfile(false)

    if (error) {
      setErrorMsg(`Gagal menyimpan profil: ${error.message}`)
      return
    }

    setSuccessMsg('Profil akun berhasil diperbarui.')
    router.refresh()
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      setErrorMsg('Password baru minimal 6 karakter.')
      return
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.')
      return
    }

    setSavingPassword(true)
    setErrorMsg('')
    setSuccessMsg('')

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    })

    setSavingPassword(false)

    if (error) {
      setErrorMsg(`Gagal mengubah password: ${error.message}`)
      return
    }

    setNewPassword('')
    setConfirmPassword('')
    setSuccessMsg('Password berhasil diubah.')
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const initial = (fullName || email || '?').trim().charAt(0).toUpperCase()

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700 flex flex-wrap justify-between items-center gap-4">
          <div>
            <button
              type="button"
              onClick={() => router.push(backHref)}
              className="text-xs text-indigo-400 hover:underline mb-1 inline-block"
            >
              ← Kembali ke Dashboard
            </button>
            <h1 className="text-2xl font-bold">Profil Akun</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Kelola nama profil, foto, password, dan preferensi tampilan Anda.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 transition"
            >
              Logout
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400 border border-emerald-500/20">
            {successMsg}
          </div>
        )}

        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat profil...</p>
        ) : (
          <div className="grid grid-cols-1 gap-6">
            {/* Foto Profil & Info Utama */}
            <form
              onSubmit={handleSaveProfile}
              className="bg-slate-800 p-6 rounded-2xl border border-slate-700 space-y-5"
            >
              <div className="flex flex-wrap items-center gap-4">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={fullName || 'Avatar'}
                    className="w-20 h-20 rounded-full object-cover border-2 border-indigo-500/40 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-indigo-600/25 border-2 border-indigo-500/40 flex items-center justify-center text-2xl font-bold text-indigo-300 shrink-0">
                    {initial}
                  </div>
                )}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{fullName || email}</span>
                    <span className="rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                      {ROLE_LABEL[role]}
                    </span>
                  </div>
                  <label className="inline-block cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition">
                    {uploadingAvatar ? 'Mengunggah...' : 'Ganti Foto Profil'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingAvatar}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void handleAvatarUpload(file)
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-700">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nama Profil</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Email Akun</label>
                  <input
                    type="email"
                    value={email}
                    readOnly
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-400 opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nomor HP (Opsional)</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
                {role === 'club_admin' && (
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Nama PB / Klub</label>
                    <input
                      type="text"
                      value={clubName}
                      onChange={(e) => setClubName(e.target.value)}
                      placeholder="Contoh: PB Panua"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                >
                  {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                </button>
              </div>
            </form>

            {/* Ubah Password */}
            <form
              onSubmit={handleChangePassword}
              className="bg-slate-800 p-6 rounded-2xl border border-slate-700 space-y-4"
            >
              <h2 className="text-lg font-bold">Ubah Password</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Password Baru</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                    required
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Konfirmasi Password Baru
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={6}
                    required
                    placeholder="Ulangi password baru"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition disabled:opacity-50"
                >
                  {savingPassword ? 'Memperbarui...' : 'Ubah Password'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
