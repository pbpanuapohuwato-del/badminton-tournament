'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { AppRole } from '@/utils/database.types'
import {
  DASHBOARD_BY_ROLE,
  ROLE_META,
  normalizeAppRoles,
  setActiveRoleCookieClient,
} from '@/utils/roleMeta'
import ThemeToggle from '@/components/ThemeToggle'

export type NavIcon =
  | 'home'
  | 'trophy'
  | 'grid'
  | 'users'
  | 'swords'
  | 'shield'
  | 'clipboard'
  | 'calendar'
  | 'user'
  | 'building'

export type NavItem = {
  href: string
  label: string
  shortLabel?: string
  icon: NavIcon
  primaryMobile?: boolean
}

function IconSvg({ name, className = 'w-5 h-5' }: { name: NavIcon; className?: string }) {
  switch (name) {
    case 'home':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
        </svg>
      )
    case 'trophy':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 21h8m-4-4v4m-5-9a5 5 0 0010 0V4H7v8zm-3-6h3m10 0h3a2 2 0 012 2v1a3 3 0 01-3 3h-2M4 6a2 2 0 00-2 2v1a3 3 0 003 3h2" />
        </svg>
      )
    case 'grid':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z" />
        </svg>
      )
    case 'users':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 00-4-4h-1m-4 6H2v-2a4 4 0 014-4h7a4 4 0 014 4v2zm-5-10a4 4 0 110-8 4 4 0 010 8zm7 2a3 3 0 100-6 3 3 0 000 6z" />
        </svg>
      )
    case 'swords':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.5 3.5L21 3l-.5 6.5L11 19l-4-4L14.5 3.5zM6 14l-3 3 4 4 3-3M3 3l5 5" />
        </svg>
      )
    case 'shield':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v6c0 5-3.5 8.5-7 9.5C8.5 20.5 5 17 5 12V6l7-3z" />
        </svg>
      )
    case 'clipboard':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 7h6m-6 4h4" />
        </svg>
      )
    case 'calendar':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      )
    case 'user':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      )
    case 'building':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4a2 2 0 114 0v4" />
        </svg>
      )
  }
}

function DashboardShellInner({
  roleLabel,
  currentRole,
  roles: initialRoles,
  email,
  items,
  children,
}: {
  roleLabel: string
  currentRole?: AppRole
  roles?: AppRole[]
  email: string
  items: NavItem[]
  children: React.ReactNode
}) {
  const [moreOpen, setMoreOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [profileName, setProfileName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [userRoles, setUserRoles] = useState<AppRole[]>(initialRoles ?? [])
  const [appTitle, setAppTitle] = useState('BADMINTON PLANNER - PBSI POHUWATO')
  const [logoUrl, setLogoUrl] = useState('')
  const [portalAppUrl, setPortalAppUrl] = useState('https://pbsipohuwato.vercel.app')
  const desktopMenuRef = useRef<HTMLDivElement | null>(null)
  const mobileMenuRef = useRef<HTMLDivElement | null>(null)
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const supabase = createClient()

  // Simpan peran aktif di cookie berdasarkan workspace yang sedang dibuka
  useEffect(() => {
    if (currentRole) {
      setActiveRoleCookieClient(currentRole)
    }
  }, [currentRole])

  // Tutup popover foto profil saat klik di luar atau tekan Escape
  useEffect(() => {
    if (!profileMenuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        desktopMenuRef.current?.contains(target) ||
        mobileMenuRef.current?.contains(target)
      ) {
        return
      }
      setProfileMenuOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [profileMenuOpen])

  useEffect(() => {
    let active = true
    void Promise.all([
      supabase.auth.getUser(),
      supabase
        .from('app_settings')
        .select('app_title, logo_url, portal_app_url')
        .eq('id', 1)
        .maybeSingle(),
    ]).then(async ([{ data: { user } }, settingsRes]) => {
      if (!active) return
      if (settingsRes.data) {
        setAppTitle(settingsRes.data.app_title)
        setLogoUrl(settingsRes.data.logo_url ?? '')
        if (settingsRes.data.portal_app_url) {
          setPortalAppUrl(settingsRes.data.portal_app_url)
        }
      }
      if (!user) return
      const { data } = await supabase
        .from('profiles')
        .select('full_name, avatar_url, role, roles')
        .eq('id', user.id)
        .maybeSingle()
      if (!active || !data) return
      setProfileName(data.full_name)
      setAvatarUrl(data.avatar_url ?? '')
      setUserRoles(normalizeAppRoles(data.role, data.roles))
    })
    return () => {
      active = false
    }
  }, [supabase])

  // Auto-logout otomatis setelah 30 menit tanpa aktivitas (termasuk saat perangkat sleep/bangun)
  useEffect(() => {
    const IDLE_TIMEOUT_MS = 30 * 60 * 1000
    const STORAGE_KEY = 'pbsi_planner_last_activity'
    let timer: ReturnType<typeof setTimeout>
    let signedOut = false

    const doIdleLogout = () => {
      if (signedOut) return
      signedOut = true
      try {
        localStorage.removeItem(STORAGE_KEY)
      } catch {
        // ignore
      }
      void supabase.auth.signOut().then(() => {
        router.push('/login?reason=idle')
        router.refresh()
      })
    }

    const resetTimer = () => {
      try {
        localStorage.setItem(STORAGE_KEY, String(Date.now()))
      } catch {
        // ignore
      }
      clearTimeout(timer)
      timer = setTimeout(doIdleLogout, IDLE_TIMEOUT_MS)
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        try {
          const last = Number(localStorage.getItem(STORAGE_KEY) || '0')
          if (last > 0 && Date.now() - last >= IDLE_TIMEOUT_MS) {
            doIdleLogout()
            return
          }
        } catch {
          // ignore
        }
        resetTimer()
      }
    }

    const events: (keyof WindowEventMap)[] = ['mousedown', 'keydown', 'touchstart', 'scroll']
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }))
    document.addEventListener('visibilitychange', handleVisibility)
    resetTimer()

    return () => {
      clearTimeout(timer)
      events.forEach((ev) => window.removeEventListener(ev, resetTimer))
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [supabase, router])

  const avatarInitial = (profileName || email || '?').trim().charAt(0).toUpperCase()

  const isActive = (href: string) => {
    const [targetPath, targetQuery] = href.split('?')
    if (pathname !== targetPath) return false
    if (!targetQuery) return true
    const expectedTab = new URLSearchParams(targetQuery).get('tab')
    const currentTab = searchParams.get('tab') ?? 'open'
    return expectedTab === currentTab
  }

  const navigate = (href: string) => {
    setMoreOpen(false)
    setProfileMenuOpen(false)
    router.push(href)
  }

  const handleSwitchRole = (targetRole: AppRole) => {
    setProfileMenuOpen(false)
    setMoreOpen(false)
    setActiveRoleCookieClient(targetRole)
    router.push(DASHBOARD_BY_ROLE[targetRole])
    router.refresh()
  }

  const handleLogout = async () => {
    setMoreOpen(false)
    setProfileMenuOpen(false)
    setActiveRoleCookieClient(null)
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const effectiveRoles = userRoles.length > 0 ? userRoles : currentRole ? [currentRole] : []
  const hasMultiRole = effectiveRoles.length > 1

  const renderProfileMenuContent = () => (
    <div className="space-y-2.5">
      <div className="pb-2.5 border-b border-slate-700/80">
        <p className="text-xs font-bold text-white truncate">{profileName || email}</p>
        <p className="text-[11px] text-slate-400 truncate">{email}</p>
        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-indigo-500/20 border border-indigo-500/30 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
          {currentRole ? ROLE_META[currentRole].icon : '👤'} Aktif: {roleLabel}
        </span>
      </div>

      {hasMultiRole && (
        <div className="space-y-1.5 pb-2.5 border-b border-slate-700/80">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
            🔄 Berpindah Mode Akses
          </p>
          {effectiveRoles.map((r) => {
            const meta = ROLE_META[r]
            const isCurrent = currentRole === r
            return (
              <button
                key={r}
                type="button"
                onClick={() => handleSwitchRole(r)}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-left transition ${
                  isCurrent
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="text-sm shrink-0">{meta.icon}</span>
                  <span className="truncate">{meta.label}</span>
                </span>
                {isCurrent ? (
                  <span className="text-[10px] font-bold opacity-90 shrink-0">✓ Aktif</span>
                ) : (
                  <span className="text-[10px] text-indigo-300 shrink-0">Pindah →</span>
                )}
              </button>
            )
          })}
        </div>
      )}

      <div className="space-y-1">
        <button
          type="button"
          onClick={() => navigate('/dashboard/profile')}
          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition text-left"
        >
          <span>⚙️</span>
          <span>Profil & Ubah Password</span>
        </button>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/15 transition text-left"
        >
          <span>🚪</span>
          <span>Keluar (Logout)</span>
        </button>
      </div>
    </div>
  )

  const primaryMobileItems = items.filter((i) => i.primaryMobile).slice(0, 3)

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col md:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:justify-between bg-slate-950/80 border-r border-slate-800 sticky top-0 h-screen p-5">
        <div className="space-y-6 overflow-y-auto pr-1 flex-1 min-h-0">
          <div>
            <div className="flex items-center gap-2.5">
              {logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt="Logo"
                  className="w-8 h-8 rounded-lg object-cover bg-white shrink-0"
                />
              )}
              <h2 className="text-sm font-bold tracking-tight text-white leading-snug">
                {appTitle}
              </h2>
            </div>
            {hasMultiRole && (
              <div className="rounded-xl bg-slate-800/70 border border-slate-700 p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                  🔄 Ganti Mode Akses ({effectiveRoles.length} Peran)
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {effectiveRoles.map((r) => {
                    const meta = ROLE_META[r]
                    const isCurrent = currentRole === r
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleSwitchRole(r)}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-left transition ${
                          isCurrent
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-900/70 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span>{meta.icon}</span>
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-[10px]">
                          {isCurrent ? '✓ Aktif' : 'Pindah →'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {portalAppUrl && (
              <a
                href={portalAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center rounded-xl bg-amber-500/15 border border-amber-500/30 py-3 text-sm font-semibold text-amber-300"
              >
                🏛️ Portal Pengkab PBSI ↗
              </a>
            )}

            <div ref={desktopMenuRef} className="relative mt-3">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="w-full flex items-center gap-3 rounded-xl bg-white/10 hover:bg-white/15 p-2.5 transition text-left"
                title={hasMultiRole ? 'Profil & Ganti Peran' : 'Buka Menu Profil'}
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={profileName || 'Profil'}
                    className="w-9 h-9 rounded-full object-cover border border-white/30 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-indigo-500/40 border border-white/30 flex items-center justify-center text-xs font-bold text-white shrink-0">
                    {avatarInitial}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">
                    {profileName || email}
                  </p>
                  <span className="inline-block text-[10px] font-semibold text-indigo-200 truncate max-w-full">
                    {roleLabel} {hasMultiRole ? `• ${effectiveRoles.length} Peran ▾` : '• Profil ▾'}
                  </span>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-xl bg-slate-900 border border-slate-700 p-3 shadow-2xl">
                  {renderProfileMenuContent()}
                </div>
              )}
            </div>
          </div>

          <nav className="space-y-1.5">
            {items.map((item) => {
              const active = isActive(item.href)
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => navigate(item.href)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition text-left ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <IconSvg name={item.icon} className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              )
            })}
          </nav>

          {portalAppUrl && (
            <div className="pt-3 border-t border-slate-800">
              <a
                href={portalAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-slate-800/80 transition"
              >
                <span>🏛️</span>
                <span className="truncate">Portal Pengkab PBSI ↗</span>
              </a>
            </div>
          )}
        </div>

        <div className="border-t border-slate-800 pt-4">
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex-1 rounded-lg bg-red-600/20 border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-600/30 transition"
            >
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Top Bar Mobile */}
      <header className="md:hidden sticky top-0 z-30 bg-slate-950/90 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo"
              className="w-7 h-7 rounded-md object-cover bg-white shrink-0"
            />
          )}
          <div className="min-w-0">
            <span className="text-xs font-bold text-white block truncate">{appTitle}</span>
            <span className="text-[10px] text-indigo-300 font-semibold">{roleLabel}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle compact />
          <div ref={mobileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              title={hasMultiRole ? 'Profil & Ganti Peran' : 'Menu Profil'}
              className="relative rounded-full focus:outline-none"
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={profileName || 'Profil'}
                  className="w-8 h-8 rounded-full object-cover border border-indigo-400/50"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-indigo-600 border border-indigo-400/50 flex items-center justify-center text-xs font-bold text-white">
                  {avatarInitial}
                </div>
              )}
              {hasMultiRole && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-amber-400 text-slate-950 text-[8px] font-black flex items-center justify-center border border-slate-950"
                  title={`${effectiveRoles.length} mode akses`}
                >
                  {effectiveRoles.length}
                </span>
              )}
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 z-50 rounded-xl bg-slate-900 border border-slate-700 p-3 shadow-2xl">
                {renderProfileMenuContent()}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Konten Utama */}
      <main className="flex-1 min-w-0 pb-24 md:pb-0">{children}</main>

      {/* Bottom Navigation Mobile (3 Menu Utama + Lainnya) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur border-t border-slate-800 grid grid-cols-4">
        {primaryMobileItems.map((item) => {
          const active = isActive(item.href)
          return (
            <button
              key={item.href}
              type="button"
              onClick={() => navigate(item.href)}
              className={`flex flex-col items-center justify-center py-2.5 px-1 text-[11px] font-medium transition ${
                active ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <IconSvg name={item.icon} className="w-5 h-5 mb-1" />
              <span className="truncate max-w-full">{item.shortLabel ?? item.label}</span>
            </button>
          )
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`flex flex-col items-center justify-center py-2.5 px-1 text-[11px] font-medium transition ${
            moreOpen ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <svg className="w-5 h-5 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span>Lainnya</span>
        </button>
      </nav>

      {/* Drawer Menu Lainnya (Mobile) */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/70 flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl bg-slate-900 border-t border-slate-700 p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Semua Menu</h3>
                <p className="text-xs text-slate-400">{email}</p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {items.map((item) => {
                const active = isActive(item.href)
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => navigate(item.href)}
                    className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-left transition ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <IconSvg name={item.icon} className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>

            {hasMultiRole && (
              <div className="rounded-xl bg-slate-800/70 border border-slate-700 p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                  🔄 Ganti Mode Akses ({effectiveRoles.length} Peran)
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {effectiveRoles.map((r) => {
                    const meta = ROLE_META[r]
                    const isCurrent = currentRole === r
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleSwitchRole(r)}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-left transition ${
                          isCurrent
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-900/70 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span>{meta.icon}</span>
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-[10px]">
                          {isCurrent ? '✓ Aktif' : 'Pindah →'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {portalAppUrl && (
              <a
                href={portalAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center rounded-xl bg-amber-500/15 border border-amber-500/30 py-3 text-sm font-semibold text-amber-300"
              >
                🏛️ Portal Pengkab PBSI ↗
              </a>
            )}

            <button
              type="button"
              onClick={() => navigate('/dashboard/profile')}
              className="w-full rounded-xl bg-indigo-600/20 border border-indigo-500/30 py-3 text-sm font-semibold text-indigo-300"
            >
              Profil Akun & Ubah Password
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full rounded-xl bg-red-600/20 border border-red-500/30 py-3 text-sm font-semibold text-red-300"
            >
              Logout
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function DashboardShell(props: {
  roleLabel: string
  currentRole?: AppRole
  roles?: AppRole[]
  email: string
  items: NavItem[]
  children: React.ReactNode
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-900 text-white">{props.children}</div>}>
      <DashboardShellInner {...props} />
    </Suspense>
  )
}
