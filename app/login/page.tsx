'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'

type AuthMode = 'login' | 'signup'

export default function LoginPage() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [appTitle, setAppTitle] = useState('BADMINTON PLANNER - PBSI POHUWATO')
  const [logoUrl, setLogoUrl] = useState('')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    let active = true
    void supabase
      .from('app_settings')
      .select('app_title, logo_url')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return
        if (data) {
          setAppTitle(data.app_title)
          setLogoUrl(data.logo_url ?? '')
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
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg('')
    setSuccessMsg('')

    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        setErrorMsg(error.message)
        setLoading(false)
        return
      }

      // Role selalu dipetakan oleh server component `/` sehingga aman dari
      // manipulasi di sisi klien.
      router.push('/')
      router.refresh()
      return
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName.trim(),
        },
      },
    })

    setLoading(false)

    if (error) {
      setErrorMsg(error.message)
      return
    }

    if (data.session) {
      router.push('/')
      router.refresh()
      return
    }

    setSuccessMsg(
      'Akun berhasil dibuat! Jika verifikasi email aktif, silakan cek kotak masuk Anda sebelum masuk.'
    )
    setMode('login')
    setPassword('')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
      <div className="w-full max-w-md rounded-xl bg-slate-800 p-8 shadow-2xl border border-slate-700">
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
          <p className="text-sm text-slate-400 mt-1">
            {mode === 'login' ? 'Silakan masuk ke akun Anda' : 'Buat akun baru untuk mendaftar turnamen'}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-lg bg-slate-900 p-1 border border-slate-700">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`rounded-md py-2 text-xs font-semibold transition ${
              mode === 'login'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`rounded-md py-2 text-xs font-semibold transition ${
              mode === 'signup'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Daftar Akun
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mb-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400 border border-emerald-500/20">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="Contoh: Budi Santoso"
              />
            </div>
          )}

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
            <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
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

          {mode === 'signup' && (
            <p className="text-xs text-slate-400 leading-relaxed">
              Akun baru otomatis terdaftar sebagai <strong className="text-slate-200">Atlet</strong>.
              Jika Anda Admin Klub atau Admin Turnamen, hubungi Super Admin untuk mengubah role akun Anda.
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
          >
            {loading
              ? 'Memproses...'
              : mode === 'login'
                ? 'Masuk'
                : 'Daftar Sekarang'}
          </button>
        </form>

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
