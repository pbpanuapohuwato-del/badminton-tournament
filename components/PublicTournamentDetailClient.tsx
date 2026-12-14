'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { Tables } from '@/utils/database.types'
import { CATEGORY_TYPE_LABEL, TOURNAMENT_FORMAT_LABEL } from '@/utils/tournamentHelpers'
import ThemeToggle from '@/components/ThemeToggle'

type PublicParticipant = Tables<'public_verified_participants'>

function Avatar({ name, photoUrl }: { name: string | null; photoUrl: string | null }) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?'
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name ?? 'Atlet'}
        className="w-11 h-11 rounded-full object-cover border border-slate-600 shrink-0"
      />
    )
  }
  return (
    <div className="w-11 h-11 rounded-full bg-indigo-600/25 border border-indigo-500/40 flex items-center justify-center text-sm font-bold text-indigo-300 shrink-0">
      {initial}
    </div>
  )
}

export default function PublicTournamentDetailClient({
  tournament,
  categories,
  participants,
}: {
  tournament: Tables<'tournaments'>
  categories: Tables<'categories'>[]
  participants: PublicParticipant[]
}) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    categories[0]?.id ?? 'all'
  )
  const [search, setSearch] = useState('')

  const visible = participants.filter((p) => {
    if (selectedCategoryId !== 'all' && p.category_id !== selectedCategoryId) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      (p.player_1_name ?? '').toLowerCase().includes(q) ||
      (p.player_2_name ?? '').toLowerCase().includes(q) ||
      (p.team_name ?? '').toLowerCase().includes(q) ||
      (p.club_name ?? '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="bg-slate-800 p-6 rounded-2xl border border-slate-700 flex flex-wrap justify-between items-start gap-4">
          <div>
            <Link
              href="/"
              className="text-xs text-indigo-400 hover:underline mb-2 inline-block print:hidden"
            >
              ← Kembali ke Daftar Turnamen
            </Link>
            <h1 className="text-2xl font-bold text-white">{tournament.title}</h1>
            <p className="text-xs md:text-sm text-slate-400 mt-1">
              📅 {tournament.start_date} s/d {tournament.end_date} • 📍{' '}
              {tournament.location || 'Lokasi menyusul'}
            </p>
          </div>
          <div className="flex gap-2 items-center print:hidden">
            <ThemeToggle compact />
            <Link
              href="/live"
              className="rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-3.5 py-2 text-xs font-semibold text-emerald-300"
            >
              ● Live Score
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-slate-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-600"
            >
              🖨 Cetak
            </button>
          </div>
        </header>

        <div className="flex flex-wrap gap-3 items-center justify-between print:hidden">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategoryId === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              Semua Kategori ({participants.length})
            </button>
            {categories.map((c) => {
              const count = participants.filter((p) => p.category_id === c.id).length
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(c.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    selectedCategoryId === c.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}
                >
                  {c.name} ({count})
                </button>
              )
            })}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atlet atau PB..."
            className="rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none min-w-[220px]"
          />
        </div>

        {categories.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Belum ada kategori yang dibuka pada turnamen ini.
          </div>
        ) : visible.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Belum ada peserta sah (terverifikasi) pada pilihan ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visible.map((p) => {
              const cat = categories.find((c) => c.id === p.category_id)
              const isDouble = p.category_type === 'double'
              const isTeam = p.category_type === 'team'

              return (
                <div
                  key={p.id}
                  className="bg-slate-800 p-5 rounded-xl border border-slate-700 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-indigo-300 font-semibold truncate">
                      {p.category_name}
                    </span>
                    <span className="shrink-0 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 font-medium">
                      ✓ Sah
                    </span>
                  </div>

                  {isTeam ? (
                    <div className="flex items-center gap-3">
                      <Avatar name={p.team_name} photoUrl={null} />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white truncate">
                          {p.team_name || 'Regu'}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">
                          PB: {p.club_name || '-'}
                        </p>
                      </div>
                    </div>
                  ) : isDouble ? (
                    <div className="flex items-center gap-3">
                      <div className="flex -space-x-2 shrink-0">
                        <Avatar name={p.player_1_name} photoUrl={p.player_1_photo} />
                        <Avatar name={p.player_2_name} photoUrl={p.player_2_photo} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white truncate">
                          {p.player_1_name} & {p.player_2_name}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">
                          PB: {p.club_name || p.player_1_club || '-'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <Avatar name={p.player_1_name} photoUrl={p.player_1_photo} />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white truncate">
                          {p.player_1_name}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">
                          PB: {p.club_name || p.player_1_club || '-'}
                        </p>
                      </div>
                    </div>
                  )}

                  {cat && (
                    <p className="text-[11px] text-slate-500">
                      {CATEGORY_TYPE_LABEL[cat.type]} • {TOURNAMENT_FORMAT_LABEL[cat.format]}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
