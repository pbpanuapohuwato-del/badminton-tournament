'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { Tables, TournamentStatus } from '@/utils/database.types'
import { TOURNAMENT_STATUS_LABEL } from '@/utils/tournamentHelpers'
import ThemeToggle from '@/components/ThemeToggle'

const STATUS_STYLE: Record<TournamentStatus, string> = {
  draft: 'bg-slate-700 text-slate-300',
  registration: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
  ongoing: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  completed: 'bg-slate-700 text-slate-300',
}

const PUBLIC_STATUS_LABEL: Record<TournamentStatus, string> = {
  ...TOURNAMENT_STATUS_LABEL,
  draft: 'Akan Datang',
}

export default function PublicHomeClient({
  tournaments,
  dashboardHref,
  appTitle,
  logoUrl,
}: {
  tournaments: Tables<'tournaments'>[]
  dashboardHref: string | null
  appTitle: string
  logoUrl: string | null
}) {
  const [filter, setFilter] = useState<'all' | TournamentStatus>('all')

  const visible = tournaments.filter((t) =>
    filter === 'all' ? true : (t.status ?? 'draft') === filter
  )

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="bg-slate-800 p-5 md:p-6 rounded-2xl border border-slate-700 flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt="Logo"
                className="w-11 h-11 rounded-xl object-cover bg-white border border-slate-600 shrink-0"
              />
            )}
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-white">{appTitle}</h1>
              <p className="text-xs md:text-sm text-slate-400 mt-0.5">
                Portal resmi turnamen bulutangkis, daftar peserta sah, dan live score.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <ThemeToggle />
            <Link
              href="/live"
              className="rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30 transition"
            >
              ● Live Score
            </Link>
            {dashboardHref ? (
              <Link
                href={dashboardHref}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                Dashboard Saya →
              </Link>
            ) : (
              <Link
                href="/login"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                Masuk / Daftar
              </Link>
            )}
          </div>
        </header>

        <div className="flex overflow-x-auto gap-2 pb-1">
          {[
            { key: 'all', label: 'Semua Turnamen' },
            { key: 'registration', label: 'Pendaftaran Dibuka' },
            { key: 'ongoing', label: 'Sedang Berlangsung' },
            { key: 'draft', label: 'Akan Datang' },
            { key: 'completed', label: 'Selesai' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key as typeof filter)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                filter === item.key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Belum ada turnamen pada kategori ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {visible.map((t) => {
              const st = (t.status ?? 'draft') as TournamentStatus
              return (
                <Link
                  key={t.id}
                  href={`/tournaments/${t.id}`}
                  className="bg-slate-800 p-6 rounded-xl border border-slate-700 hover:border-indigo-500 transition flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <h2 className="text-lg font-bold text-white">{t.title}</h2>
                      <span
                        className={`shrink-0 text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_STYLE[st]}`}
                      >
                        {PUBLIC_STATUS_LABEL[st]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-3">
                      {t.description || 'Lihat kategori dan daftar peserta sah turnamen ini.'}
                    </p>
                  </div>
                  <div className="flex justify-between items-center text-xs text-slate-400 border-t border-slate-700 pt-3">
                    <span>
                      📅 {t.start_date} s/d {t.end_date} • 📍 {t.location || 'Lokasi menyusul'}
                    </span>
                    <span className="text-indigo-400 font-semibold">Lihat Peserta →</span>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
