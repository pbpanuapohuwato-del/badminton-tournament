'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { resizeAndCropSquareImage } from '@/utils/imageUpload'

async function fetchAppSettings(supabase: ReturnType<typeof createClient>) {
  return supabase.from('app_settings').select('*').eq('id', 1).maybeSingle()
}

export default function AppSettingsClient() {
  const [appTitle, setAppTitle] = useState('BADMINTON PLANNER - PBSI POHUWATO')
  const [logoUrl, setLogoUrl] = useState('')
  const [adminWhatsapp, setAdminWhatsapp] = useState('')
  const [portalAppUrl, setPortalAppUrl] = useState('https://pbsi-pohuwato-portal.vercel.app')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const router = useRouter()
  const supabase = createClient()

  const apply = useCallback((res: Awaited<ReturnType<typeof fetchAppSettings>>) => {
    if (res.data) {
      setAppTitle(res.data.app_title)
      setLogoUrl(res.data.logo_url ?? '')
      setAdminWhatsapp(res.data.admin_whatsapp ?? '')
      setPortalAppUrl(res.data.portal_app_url ?? 'https://pbsi-pohuwato-portal.vercel.app')
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void fetchAppSettings(supabase).then((res) => {
      if (active) apply(res)
    })
    return () => {
      active = false
    }
  }, [supabase, apply])

  const handleLogoUpload = async (file: File) => {
    setUploading(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      const processed = await resizeAndCropSquareImage(file, 512, 0.9)
      const path = `branding/logo-${crypto.randomUUID()}.webp`
      const { error: uploadErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, processed, { upsert: true, contentType: 'image/webp' })

      if (uploadErr) {
        throw new Error(`Gagal mengunggah logo: ${uploadErr.message}`)
      }

      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      setLogoUrl(data.publicUrl)
      setSuccessMsg('Logo berhasil diunggah. Klik Simpan Pengaturan untuk menerapkan.')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses logo.')
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setErrorMsg('')
    setSuccessMsg('')

    const { error } = await supabase
      .from('app_settings')
      .upsert({
        id: 1,
        app_title: appTitle.trim() || 'BADMINTON PLANNER - PBSI POHUWATO',
        logo_url: logoUrl.trim() || null,
        admin_whatsapp: adminWhatsapp.trim() || null,
        portal_app_url: portalAppUrl.trim() || null,
        updated_at: new Date().toISOString(),
      })

    setSaving(false)

    if (error) {
      setErrorMsg(`Gagal menyimpan pengaturan: ${error.message}`)
      return
    }

    setSuccessMsg('Pengaturan aplikasi berhasil disimpan.')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700">
          <h1 className="text-2xl font-bold">Pengaturan Aplikasi</h1>
          <p className="text-sm text-slate-400 mt-1">
            Atur judul dan logo aplikasi (seperti logo PBSI) yang tampil di seluruh halaman.
          </p>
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
          <p className="text-center text-slate-400 py-10">Memuat pengaturan...</p>
        ) : (
          <form
            onSubmit={handleSave}
            className="bg-slate-800 p-6 rounded-2xl border border-slate-700 space-y-5"
          >
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Judul Aplikasi
              </label>
              <input
                type="text"
                value={appTitle}
                onChange={(e) => setAppTitle(e.target.value)}
                required
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Nomor WhatsApp Panitia / Admin Utama
              </label>
              <input
                type="tel"
                value={adminWhatsapp}
                onChange={(e) => setAdminWhatsapp(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Digunakan sebagai nomor tujuan otomatis saat PB mengirim konfirmasi pendaftaran akun
                melalui WhatsApp.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                URL Website Portal Pengkab PBSI Pohuwato
              </label>
              <input
                type="url"
                value={portalAppUrl}
                onChange={(e) => setPortalAppUrl(e.target.value)}
                placeholder="https://pbsi-pohuwato-portal.vercel.app"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Tautan navigasi 2 arah menuju Website Resmi &amp; Portal Pengkab PBSI Pohuwato.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-300">
                Logo Aplikasi (Otomatis Crop & Kompres)
              </label>
              <div className="flex flex-wrap items-center gap-4">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt="Logo Aplikasi"
                    className="w-16 h-16 rounded-xl object-cover border border-slate-600 bg-white"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-indigo-600/25 border border-indigo-500/40 flex items-center justify-center text-xs font-bold text-indigo-300">
                    LOGO
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <label className="cursor-pointer rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition">
                    {uploading ? 'Mengunggah...' : 'Upload Logo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void handleLogoUpload(file)
                      }}
                    />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl('')}
                      className="rounded-lg bg-red-600/15 border border-red-500/30 px-3 py-2 text-xs font-semibold text-red-400"
                    >
                      Hapus Logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || uploading}
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
