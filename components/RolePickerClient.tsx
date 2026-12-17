'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AppRole } from '@/utils/database.types'
import { createClient } from '@/utils/supabase/client'
import { DASHBOARD_BY_ROLE, ROLE_META, setActiveRoleCookieClient } from '@/utils/roleMeta'
import ThemeToggle from '@/components/ThemeToggle'

export default function RolePickerClient({
  fullName,
  email,
  avatarUrl,
  roles,
  activeRole,
  appTitle,
  logoUrl,
  portalAppUrl,
}: {
  fullName: string
  email: string
  avatarUrl: string | null
  roles: AppRole[]
  activeRole: AppRole
  appTitle: string
  logoUrl: string | null
  portalAppUrl: string
}) {
  const [enteringRole, setEnteringRole] = useState<AppRole | null>(null)
  const router = useRouter()
  const supabase = createClient()

  const initial = (fullName || email || '?').trim().charAt(0).toUpperCase()

  const handleChooseRole = (role: AppRole) => {
    setEnteringRole(role)
    setActiveRoleCookieClient(role)
    router.push(DASHBOARD_BY_ROLE[role])
    router.refresh()
  }

  const handleLogout = async () => {
    setActiveRoleCookieClient(null)
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-3xl space-y-6">
        {/* Header Aplikasi */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt="Logo"
                className="w-11 h-11 rounded-xl object-cover bg-white shadow shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-xl shrink-0">
                🏸
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                Multi-Akses Akun
              </p>
              <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
                {appTitle}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg bg-red-600/20 border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-600/30 transition"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Kartu Sambutan Pengguna */}
        <div className="rounded-2xl bg-slate-800/90 border border-slate-700 p-5 sm:p-7 shadow-xl space-y-6">
          <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-slate-700/80">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={fullName}
                className="w-14 h-14 rounded-full object-cover border-2 border-indigo-400/60 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-indigo-600 border-2 border-indigo-400/60 flex items-center justify-center text-xl font-extrabold text-white shrink-0">
                {initial}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-400">Selamat datang kembali,</p>
              <h2 className="text-xl font-extrabold text-white truncate">{fullName}</h2>
              <p className="text-xs text-slate-400 truncate">{email}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 px-3 py-1 text-xs font-semibold text-indigo-300">
              🔑 {roles.length} Mode Akses Tersedia
            </span>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-1">
              Ingin masuk sebagai peran apa sekarang?
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Pilih salah satu mode akses di bawah ini. Anda dapat berpindah peran kapan saja dengan
              mengklik <strong>foto profil</strong> tanpa perlu logout.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {roles.map((r) => {
                const meta = ROLE_META[r]
                const isLast = activeRole === r
                const isEntering = enteringRole === r
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={enteringRole !== null}
                    onClick={() => handleChooseRole(r)}
                    className={`group relative text-left rounded-xl bg-slate-900/70 border p-4 transition-all duration-150 ${meta.cardAccentClass} disabled:opacity-60`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-2xl shrink-0 group-hover:scale-105 transition-transform">
                        {meta.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-white group-hover:text-indigo-200 transition">
                            {meta.label}
                          </span>
                          {isLast && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                              Terakhir
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {meta.description}
                        </p>
                        <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                          {isEntering ? 'Membuka ruang kerja...' : 'Masuk ke Mode Ini →'}
                        </div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Footer Bantuan */}
          <div className="pt-4 border-t border-slate-700/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={() => router.push('/')}
              className="text-slate-400 hover:text-white transition"
            >
              ← Kembali ke Beranda Turnamen Publik
            </button>
            {portalAppUrl && (
              <a
                href={portalAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 px-3 py-1.5 font-semibold text-amber-300 hover:bg-amber-500/25 transition"
              >
                🏛️ Buka Portal Pengkab PBSI ↗
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
