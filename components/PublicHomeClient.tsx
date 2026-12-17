'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { Tables, TournamentStatus } from '@/utils/database.types'
import { TOURNAMENT_STATUS_LABEL } from '@/utils/tournamentHelpers'
import { formatIndonesianDate, parseTournamentPublicInfo } from '@/utils/tournamentInfo'
import ThemeToggle from '@/components/ThemeToggle'

const STATUS_STYLE: Record<TournamentStatus, string> = {
  draft: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
  registration: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30',
  ongoing: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30',
  completed: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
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
  portalAppUrl,
}: {
  tournaments: Tables<'tournaments'>[]
  dashboardHref: string | null
  appTitle: string
  logoUrl: string | null
  portalAppUrl: string | null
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
                Portal resmi informasi turnamen bulutangkis, pendaftaran, peserta sah, dan live score.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <ThemeToggle />
            {portalAppUrl && (
              <>
                <a
                  href={portalAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-sky-600/15 border border-sky-500/30 px-3.5 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-600/25 transition"
                >
                  🏛️ Portal Pengkab PBSI ↗
                </a>
                <a
                  href={`${portalAppUrl.replace(/\/$/, '')}/panduan?app=planner`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-slate-700/80 border border-slate-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-600 transition"
                >
                  📖 Panduan
                </a>
              </>
            )}
            <Link
              href="/live"
              className="rounded-lg bg-emerald-600/15 border border-emerald-500/30 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 transition"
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
              const info = parseTournamentPublicInfo(t.public_info)
              return (
                <Link
                  key={t.id}
                  href={`/tournaments/${t.id}`}
                  className="bg-slate-800 rounded-2xl border border-slate-700 hover:border-indigo-500 transition overflow-hidden flex flex-col justify-between group"
                >
                  <div>
                    {info.poster_url && (
                      <div className="h-44 w-full bg-slate-900 overflow-hidden border-b border-slate-700">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={info.poster_url}
                          alt={`Poster ${t.title}`}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition"
                        />
                      </div>
                    )}
                    <div className="p-6 pb-4 space-y-3">
                      <div className="flex justify-between items-start gap-2">
                        <h2 className="text-lg font-bold text-white leading-snug">{t.title}</h2>
                        <span
                          className={`shrink-0 text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_STYLE[st]}`}
                        >
                          {PUBLIC_STATUS_LABEL[st]}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-2">
                        {t.description ||
                          'Lihat informasi lengkap turnamen, syarat pendaftaran, hadiah, dan daftar peserta sah.'}
                      </p>

                      {(info.total_prize_pool || info.registration_deadline) && (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          {info.total_prize_pool && (
                            <span className="rounded-full bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-400">
                              🏆 {info.total_prize_pool}
                            </span>
                          )}
                          {info.registration_deadline && (
                            <span className="rounded-full bg-indigo-500/10 border border-indigo-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                              ⏳ Tutup: {formatIndonesianDate(info.registration_deadline)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-slate-400 border-t border-slate-700 px-6 py-3.5">
                    <span>
                      📅 {formatIndonesianDate(t.start_date)} – {formatIndonesianDate(t.end_date)} •
                      📍 {t.location || 'Lokasi menyusul'}
                    </span>
                    <span className="text-indigo-400 font-semibold">Lihat Info & Peserta →</span>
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
