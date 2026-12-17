'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { resizeAndCropSquareImage } from '@/utils/imageUpload'
import { setActiveRoleCookieClient } from '@/utils/roleMeta'

type AuthMode = 'login' | 'signup_pb' | 'forgot'

type ClubScopeOption = 'pohuwato_member' | 'pohuwato_non_member' | 'external_guest'

type RegisteredPbSummary = {
  clubName: string
  clubPbsiId: string
  clubScope: ClubScopeOption
  originRegion: string
  officialName: string
  email: string
  phone: string
  hasSession: boolean
}

function buildPbWhatsAppUrl(
  adminPhone: string,
  appTitle: string,
  summary: RegisteredPbSummary
): string {
  const scopeText =
    summary.clubScope === 'external_guest'
      ? `PB Tamu / Luar Daerah (${summary.originRegion || 'Luar Pohuwato'})`
      : summary.clubScope === 'pohuwato_non_member'
        ? 'PB Lokal Pohuwato (Non-Anggota / Komunitas)'
        : 'PB Anggota PBSI Pohuwato (Menunggu Pengesahan Pengkab)'
  const lines = [
    `Halo Panitia ${appTitle},`,
    `Kami telah mendaftarkan Akun PB baru dengan rincian sebagai berikut:`,
    ``,
    `• Nama PB: ${summary.clubName}`,
    `• Jenis PB: ${scopeText}`,
    `• ID PBSI PB: ${summary.clubPbsiId || '-'}`,
    `• Nama Official / PJ: ${summary.officialName}`,
    `• Email Akun: ${summary.email}`,
    `• No. WhatsApp Official: ${summary.phone}`,
    ``,
    `Mohon bantuan verifikasi dan validasi akun PB kami agar dapat mendaftarkan atlet ke turnamen. Terima kasih.`,
  ]
  const text = encodeURIComponent(lines.join('\n'))
  const digits = adminPhone.replace(/[^\d+]/g, '').replace(/^\+/, '')
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits
  return normalized ? `https://wa.me/${normalized}?text=${text}` : `https://wa.me/?text=${text}`
}

export default function LoginPage() {
  const [mode, setMode] = useState<AuthMode>('login')

  // Login / Forgot
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // Form Pendaftaran Akun PB
  const [clubName, setClubName] = useState('')
  const [clubScope, setClubScope] = useState<ClubScopeOption>('pohuwato_non_member')
  const [originRegion, setOriginRegion] = useState('')
  const [clubPbsiId, setClubPbsiId] = useState('')
  const [clubLogoUrl, setClubLogoUrl] = useState('')
  const [officialName, setOfficialName] = useState('')
  const [officialPhone, setOfficialPhone] = useState('')
  const [officialPhotoUrl, setOfficialPhotoUrl] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [uploading, setUploading] = useState<'logo' | 'official' | null>(null)
  const [registeredPb, setRegisteredPb] = useState<RegisteredPbSummary | null>(null)

  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [appTitle, setAppTitle] = useState('BADMINTON PLANNER - PBSI POHUWATO')
  const [logoUrl, setLogoUrl] = useState('')
  const [adminWhatsapp, setAdminWhatsapp] = useState('')

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    let active = true
    void supabase
      .from('app_settings')
      .select('app_title, logo_url, admin_whatsapp')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return
        if (data) {
          setAppTitle(data.app_title)
          setLogoUrl(data.logo_url ?? '')
          setAdminWhatsapp(data.admin_whatsapp ?? '')
        }
        if (typeof window !== 'undefined' && window.location.search.includes('reason=idle')) {
          setErrorMsg('Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 30 menit.')
        }
      })
    return () => {
      active = false
    }
  }, [supabase])

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setErrorMsg('')
    setSuccessMsg('')
    setRegisteredPb(null)
  }

  const handleUploadPbImage = async (file: File, kind: 'logo' | 'official') => {
    setUploading(kind)
    setErrorMsg('')
    try {
      const processed = await resizeAndCropSquareImage(file, 512, 0.85)
      const path = `pb-registration/${kind}-${crypto.randomUUID()}.webp`
      const { error: uploadErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, processed, { upsert: true, contentType: 'image/webp' })

      if (uploadErr) {
        throw new Error(`Gagal mengunggah gambar: ${uploadErr.message}`)
      }

      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      if (kind === 'logo') {
        setClubLogoUrl(data.publicUrl)
      } else {
        setOfficialPhotoUrl(data.publicUrl)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses gambar.')
    } finally {
      setUploading(null)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg('')
    setSuccessMsg('')

    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setErrorMsg(
          error.message === 'Invalid login credentials'
            ? 'Email atau password salah. Gunakan "Lupa Password" atau hubungi Super Admin.'
            : error.message
        )
        setLoading(false)
        return
      }

      setActiveRoleCookieClient(null)
      router.push('/pilih-peran')
      router.refresh()
      return
    }

    if (mode === 'forgot') {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      })
      setLoading(false)

      if (error) {
        setErrorMsg(`Gagal mengirim email reset password: ${error.message}`)
        return
      }

      setSuccessMsg(
        'Tautan reset password telah dikirim ke email Anda. Silakan cek kotak masuk (atau folder Spam). Jika belum masuk, hubungi Super Admin untuk reset password manual.'
      )
      return
    }

    // Mode: Daftar Akun PB
    if (!clubName.trim() || !officialName.trim() || !officialPhone.trim()) {
      setErrorMsg('Nama PB, Nama Official, dan Nomor WhatsApp Official wajib diisi.')
      setLoading(false)
      return
    }
    if (clubScope === 'external_guest' && !originRegion.trim()) {
      setErrorMsg('Untuk PB Tamu / Luar Daerah, asal Kabupaten/Kota/Provinsi wajib diisi.')
      setLoading(false)
      return
    }
    if (password.length < 6) {
      setErrorMsg('Password minimal 6 karakter.')
      setLoading(false)
      return
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.')
      setLoading(false)
      return
    }

    const finalOrigin =
      clubScope === 'external_guest' ? originRegion.trim() : 'Kab. Pohuwato'

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          account_type: 'club_admin',
          full_name: officialName.trim(),
          phone: officialPhone.trim(),
          club_name: clubName.trim(),
          club_pbsi_id: clubPbsiId.trim() || null,
          club_logo_url: clubLogoUrl || null,
          avatar_url: officialPhotoUrl || null,
          club_scope: clubScope,
          origin_region: finalOrigin,
        },
      },
    })

    setLoading(false)

    if (error) {
      setErrorMsg(`Pendaftaran gagal: ${error.message}`)
      return
    }

    setRegisteredPb({
      clubName: clubName.trim(),
      clubPbsiId: clubPbsiId.trim(),
      clubScope,
      originRegion: finalOrigin,
      officialName: officialName.trim(),
      email: email.trim(),
      phone: officialPhone.trim(),
      hasSession: Boolean(data.session),
    })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-8">
      <div
        className={`w-full ${
          mode === 'signup_pb' && !registeredPb ? 'max-w-xl' : 'max-w-md'
        } rounded-2xl bg-slate-800 p-6 sm:p-8 shadow-2xl border border-slate-700`}
      >
        <div className="mb-6 text-center flex flex-col items-center">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo"
              className="w-14 h-14 rounded-xl object-cover bg-white border border-slate-600 mb-3"
            />
          )}
          <h1 className="text-xl font-bold text-white">{appTitle}</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {mode === 'login'
              ? 'Masuk ke akun PB, Wasit, atau Panitia'
              : mode === 'signup_pb'
                ? 'Pendaftaran Akun Perkumpulan Bulutangkis (PB)'
                : 'Reset Password Akun Anda'}
          </p>
        </div>

        {/* Tab Navigasi */}
        {!registeredPb && (
          <div className="mb-6 grid grid-cols-3 rounded-xl bg-slate-900 p-1 border border-slate-700 gap-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup_pb')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'signup_pb'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Daftar Akun PB
            </button>
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'forgot'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Lupa Password
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 rounded-lg bg-red-500/10 p-3 text-xs sm:text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mb-4 rounded-lg bg-emerald-500/10 p-3 text-xs sm:text-sm text-emerald-400 border border-emerald-500/20">
            {successMsg}
          </div>
        )}

        {/* Layar Sukses Pendaftaran Akun PB + Tombol WA Otomatis ke Panitia */}
        {registeredPb ? (
          <div className="space-y-5">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-center space-y-1">
              <p className="text-base font-bold text-emerald-400">
                ✓ Pendaftaran Akun PB Berhasil Dikirim!
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Akun PB Anda berstatus <strong>Menunggu Verifikasi & Validasi</strong> oleh Admin
                Turnamen / Super Admin. Kirim konfirmasi melalui WhatsApp agar proses verifikasi
                lebih cepat.
              </p>
            </div>

            <div className="rounded-xl bg-slate-900/60 border border-slate-700 p-4 text-xs text-slate-300 space-y-1.5">
              <p>
                <strong>Nama PB:</strong> {registeredPb.clubName}
              </p>
              <p>
                <strong>ID PBSI PB:</strong> {registeredPb.clubPbsiId || '-'}
              </p>
              <p>
                <strong>Official / PJ:</strong> {registeredPb.officialName}
              </p>
              <p>
                <strong>Email Akun:</strong> {registeredPb.email}
              </p>
              <p>
                <strong>No. WhatsApp:</strong> {registeredPb.phone}
              </p>
            </div>

            <div className="space-y-2.5">
              <a
                href={buildPbWhatsAppUrl(adminWhatsapp, appTitle, registeredPb)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-500 transition shadow-sm"
              >
                📲 Kirim Hasil Pendaftaran via WhatsApp ke Panitia
              </a>

              {registeredPb.hasSession ? (
                <button
                  type="button"
                  onClick={() => {
                    router.push('/dashboard/club-admin')
                    router.refresh()
                  }}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition"
                >
                  Masuk ke Dashboard PB →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRegisteredPb(null)
                    setMode('login')
                    setPassword('')
                    setConfirmPassword('')
                    setSuccessMsg(
                      'Silakan cek email Anda jika verifikasi email aktif, lalu login dengan akun PB Anda.'
                    )
                  }}
                  className="w-full rounded-xl bg-slate-700 py-2.5 text-sm font-semibold text-white hover:bg-slate-600 transition"
                >
                  Kembali ke Halaman Masuk
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* MODE: LOGIN */}
            {mode === 'login' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    placeholder="nama@email.com"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-300">Password</label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-semibold text-indigo-400 hover:underline"
                    >
                      Lupa password?
                    </button>
                  </div>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    placeholder="••••••••"
                  />
                </div>
              </>
            )}

            {/* MODE: DAFTAR AKUN PB */}
            {mode === 'signup_pb' && (
              <div className="space-y-4">
                <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/30 p-3 text-xs text-indigo-300 leading-relaxed">
                  Pendaftaran peserta turnamen dilakukan melalui <strong>Akun PB</strong>. Tidak ada
                  PB yang otomatis menjadi anggota Pengkab PBSI Pohuwato — pengesahan anggota resmi
                  hanya dilakukan oleh <strong>Admin Pengkab PBSI Pohuwato</strong>.
                </div>

                {/* Pilihan Jenis PB (3 Klasifikasi) */}
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-300">
                    Status &amp; Domisili PB <span className="text-red-400">*</span>
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => setClubScope('pohuwato_member')}
                      className={`text-left rounded-xl border p-3 transition ${
                        clubScope === 'pohuwato_member'
                          ? 'bg-indigo-600/20 border-indigo-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <p className="text-xs font-bold">🏛️ PB Anggota Resmi PBSI Pohuwato</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Domisili Kab. Pohuwato yang sudah ber-SK / mengajukan pengesahan ke Pengkab
                        PBSI Pohuwato.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setClubScope('pohuwato_non_member')}
                      className={`text-left rounded-xl border p-3 transition ${
                        clubScope === 'pohuwato_non_member'
                          ? 'bg-amber-600/20 border-amber-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <p className="text-xs font-bold">
                        🏸 PB Lokal Pohuwato (Non-Anggota / Komunitas)
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Domisili Kab. Pohuwato, namun belum/tidak bergabung menjadi anggota Pengkab
                        PBSI Pohuwato. Dapat ikut kategori Open &amp; Lokal Domisili.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setClubScope('external_guest')}
                      className={`text-left rounded-xl border p-3 transition ${
                        clubScope === 'external_guest'
                          ? 'bg-sky-600/20 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <p className="text-xs font-bold">✈️ PB Tamu / Luar Daerah</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Berasal dari luar Kab. Pohuwato — khusus mengikuti kategori Open.
                      </p>
                    </button>
                  </div>

                  {clubScope === 'external_guest' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Asal Kabupaten / Kota / Provinsi <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={originRegion}
                        onChange={(e) => setOriginRegion(e.target.value)}
                        required
                        placeholder="Contoh: Kota Gorontalo / Kab. Boalemo / Manado"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Nama PB <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={clubName}
                      onChange={(e) => setClubName(e.target.value)}
                      required
                      placeholder="Contoh: PB Panua"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      ID PBSI PB (Jika ada)
                    </label>
                    <input
                      type="text"
                      value={clubPbsiId}
                      onChange={(e) => setClubPbsiId(e.target.value)}
                      placeholder="Opsional"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Nama Official / Penanggung Jawab <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={officialName}
                      onChange={(e) => setOfficialName(e.target.value)}
                      required
                      placeholder="Contoh: Asram Husuna"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Nomor WhatsApp / HP Official <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="tel"
                      value={officialPhone}
                      onChange={(e) => setOfficialPhone(e.target.value)}
                      required
                      placeholder="Contoh: 081234567890"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Email Aktif <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="official@pb-anda.com"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Password <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="Minimal 6 karakter"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Ulangi Password <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="Ketik ulang password"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                    />
                  </div>
                </div>

                {/* Upload Logo PB & Foto Official (otomatis dikompres) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3 space-y-2">
                    <label className="block text-xs font-semibold text-slate-300">
                      Logo PB (Jika ada)
                    </label>
                    <div className="flex items-center gap-3">
                      {clubLogoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={clubLogoUrl}
                          alt="Logo PB"
                          className="w-12 h-12 rounded-lg object-cover bg-white border border-slate-600 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                          Logo
                        </div>
                      )}
                      <label className="cursor-pointer rounded-lg bg-indigo-600/20 border border-indigo-500/30 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/30 transition">
                        {uploading === 'logo' ? 'Mengompres...' : 'Upload Logo'}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploading !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) void handleUploadPbImage(f, 'logo')
                            e.target.value = ''
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3 space-y-2">
                    <label className="block text-xs font-semibold text-slate-300">
                      Foto Official (Kompres Otomatis)
                    </label>
                    <div className="flex items-center gap-3">
                      {officialPhotoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={officialPhotoUrl}
                          alt="Foto Official"
                          className="w-12 h-12 rounded-full object-cover border border-slate-600 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                          Foto
                        </div>
                      )}
                      <label className="cursor-pointer rounded-lg bg-indigo-600/20 border border-indigo-500/30 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/30 transition">
                        {uploading === 'official' ? 'Mengompres...' : 'Upload Foto'}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploading !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) void handleUploadPbImage(f, 'official')
                            e.target.value = ''
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* MODE: LUPA PASSWORD */}
            {mode === 'forgot' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Masukkan email akun PB Anda yang terdaftar. Sistem akan mengirim tautan reset
                  password otomatis ke email tersebut.
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Email Terdaftar
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                    placeholder="nama@email.com"
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  💡 Lupa email atau tidak menerima tautan? Hubungi <strong>Super Admin</strong>{' '}
                  untuk mereset password akun Anda secara manual.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || uploading !== null}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
            >
              {loading
                ? 'Memproses...'
                : mode === 'login'
                  ? 'Masuk'
                  : mode === 'signup_pb'
                    ? 'Kirim Pendaftaran Akun PB'
                    : 'Kirim Link Reset ke Email'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-700 flex items-center justify-between text-xs">
          <Link href="/" className="text-slate-400 hover:text-white transition">
            ← Beranda
          </Link>
          <Link
            href="/live"
            className="font-semibold text-indigo-400 hover:text-indigo-300 transition"
          >
            Live Score Publik →
          </Link>
        </div>
      </div>
    </div>
  )
}
