'use client'

import { useEffect, useState } from 'react'

export type ThemeMode = 'light' | 'dark'

export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<ThemeMode>('light')

  useEffect(() => {
    const saved = localStorage.getItem('smash-theme')
    const initial: ThemeMode = saved === 'dark' ? 'dark' : 'light'
    document.documentElement.classList.toggle('dark', initial === 'dark')
    const id = requestAnimationFrame(() => setTheme(initial))
    return () => cancelAnimationFrame(id)
  }, [])

  const toggle = () => {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    localStorage.setItem('smash-theme', next)
    document.documentElement.classList.toggle('dark', next === 'dark')
  }

  return (
    <button
      type="button"
      onClick={toggle}
      title={theme === 'light' ? 'Ganti ke Mode Gelap' : 'Ganti ke Mode Terang'}
      className="rounded-lg border border-slate-700/60 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 transition inline-flex items-center gap-1.5"
    >
      <span>{theme === 'light' ? '🌙' : '☀️'}</span>
      {!compact && <span>{theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}</span>}
    </button>
  )
}
