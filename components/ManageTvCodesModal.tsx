'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import type { Tables } from '@/utils/database.types'
import { generateTvAccessCode } from '@/utils/tvAccessCode'

async function fetchTvDisplays(
  supabase: ReturnType<typeof createClient>,
  tournamentId: string
) {
  return supabase
    .from('tv_court_displays')
    .select('*')
    .eq('tournament_id', tournamentId)
    .order('venue_name', { ascending: true })
    .order('court_name', { ascending: true })
}

export default function ManageTvCodesModal({
  tournament,
  onClose,
  onChanged,
}: {
  tournament: Tables<'tournaments'>
  onClose: () => void
  onChanged?: () => void
}) {
  const [displays, setDisplays] = useState<Tables<'tv_court_displays'>[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Form tambah cepat (batch beberapa lapangan) atau 1 lapangan custom
  const [mode, setMode] = useState<'batch' | 'single'>('batch')
  const [venueName, setVenueName] = useState(tournament.location?.trim() || 'GOR Utama')
  const [courtCount, setCourtCount] = useState(3)
  const [customCourtName, setCustomCourtName] = useState('Lapangan 1')
  const [customCode, setCustomCode] = useState('')

  const supabase = createClient()

  const applyRes = useCallback(
    (res: Awaited<ReturnType<typeof fetchTvDisplays>>) => {
      if (res.error) {
        setErrorMsg(`Gagal memuat kode layar TV: ${res.error.message}`)
      } else {
        setDisplays(res.data ?? [])
      }
      setLoading(false)
    },
    []
  )

  const loadDisplays = useCallback(async () => {
    const res = await fetchTvDisplays(supabase, tournament.id)
    applyRes(res)
  }, [supabase, tournament.id, applyRes])

  useEffect(() => {
    let active = true
    void fetchTvDisplays(supabase, tournament.id).then((res) => {
      if (active) applyRes(res)
    })
    return () => {
      active = false
    }
  }, [supabase, tournament.id, applyRes])

  const groupedByVenue = useMemo(() => {
    const map = new Map<string, Tables<'tv_court_displays'>[]>()
    for (const d of displays) {
      const list = map.get(d.venue_name) ?? []
      list.push(d)
      map.set(d.venue_name, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.court_name.localeCompare(b.court_name, 'id', { numeric: true }))
    }
    return Array.from(map.entries())
  }, [displays])

  const handleBatchCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanVenue = venueName.trim()
    if (!cleanVenue) {
      setErrorMsg('Nama gedung / venue wajib diisi.')
      return
    }
    const total = Math.min(20, Math.max(1, courtCount))

    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    const existingKeys = new Set(
      displays.map((d) => `${d.venue_name.trim().toLowerCase()}::${d.court_name.trim().toLowerCase()}`)
    )

    const rowsToInsert: {
      tournament_id: string
      venue_name: string
      court_name: string
      access_code: string
    }[] = []

    for (let i = 1; i <= total; i++) {
      const cName = `Lapangan ${i}`
      const key = `${cleanVenue.toLowerCase()}::${cName.toLowerCase()}`
      if (existingKeys.has(key)) continue
      rowsToInsert.push({
        tournament_id: tournament.id,
        venue_name: cleanVenue,
        court_name: cName,
        access_code: generateTvAccessCode(tournament.title, cleanVenue, cName),
      })
    }

    if (rowsToInsert.length === 0) {
      setBusy(false)
      setErrorMsg(`Lapangan 1 s/d Lapangan ${total} di gedung "${cleanVenue}" sudah terdaftar.`)
      return
    }

    const { error } = await supabase.from('tv_court_displays').insert(rowsToInsert)
    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal membuat kode lapangan: ${error.message}`)
      return
    }

    setSuccessMsg(`${rowsToInsert.length} kode Layar TV berhasil dibuat untuk ${cleanVenue}.`)
    await loadDisplays()
    onChanged?.()
  }

  const handleSingleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanVenue = venueName.trim()
    const cleanCourt = customCourtName.trim()
    if (!cleanVenue || !cleanCourt) {
      setErrorMsg('Nama gedung dan nama lapangan wajib diisi.')
      return
    }

    const finalCode =
      customCode.trim().toUpperCase().replace(/\s+/g, '-') ||
      generateTvAccessCode(tournament.title, cleanVenue, cleanCourt)

    if (finalCode.length < 4) {
      setErrorMsg('Kode Layar TV minimal 4 karakter.')
      return
    }

    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    const { error } = await supabase.from('tv_court_displays').insert({
      tournament_id: tournament.id,
      venue_name: cleanVenue,
      court_name: cleanCourt,
      access_code: finalCode,
    })

    setBusy(false)

    if (error) {
      setErrorMsg(
        error.code === '23505'
          ? 'Lapangan di gedung tersebut atau kode akses sudah digunakan. Gunakan nama/kode lain.'
          : `Gagal menambah kode TV: ${error.message}`
      )
      return
    }

    setCustomCode('')
    setSuccessMsg(`Kode TV untuk ${cleanCourt} (${cleanVenue}) berhasil ditambahkan.`)
    await loadDisplays()
    onChanged?.()
  }

  const handleRegenerateCode = async (d: Tables<'tv_court_displays'>) => {
    setBusy(true)
    setErrorMsg('')
    const newCode = generateTvAccessCode(tournament.title, d.venue_name, d.court_name)
    const { error } = await supabase
      .from('tv_court_displays')
      .update({ access_code: newCode, updated_at: new Date().toISOString() })
      .eq('id', d.id)

    setBusy(false)
    if (error) {
      setErrorMsg(`Gagal mereset kode: ${error.message}`)
      return
    }
    setSuccessMsg(`Kode baru untuk ${d.court_name}: ${newCode}`)
    await loadDisplays()
    onChanged?.()
  }

  const handleToggleActive = async (d: Tables<'tv_court_displays'>) => {
    setBusy(true)
    setErrorMsg('')
    const { error } = await supabase
      .from('tv_court_displays')
      .update({ is_active: !d.is_active, updated_at: new Date().toISOString() })
      .eq('id', d.id)

    setBusy(false)
    if (error) {
      setErrorMsg(`Gagal mengubah status kode: ${error.message}`)
      return
    }
    await loadDisplays()
    onChanged?.()
  }

  const handleDelete = async (d: Tables<'tv_court_displays'>) => {
    setBusy(true)
    setErrorMsg('')
    const { error } = await supabase.from('tv_court_displays').delete().eq('id', d.id)
    setBusy(false)
    if (error) {
      setErrorMsg(`Gagal menghapus kode: ${error.message}`)
      return
    }
    await loadDisplays()
    onChanged?.()
  }

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedId(id)
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000)
    } catch {
      setErrorMsg(`Salin manual kode: ${code}`)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
      <div className="bg-slate-800 rounded-2xl max-w-3xl w-full border border-slate-700 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-700 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
              📺 Akses Internal Panitia
            </p>
            <h2 className="text-lg font-bold text-white mt-0.5">
              Kelola Kode Layar TV — {tournament.title}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Setiap lapangan memiliki kode unik. Sekali disetel di TV samping lapangan, layar TV
              akan otomatis menampilkan pertandingan lapangan tersebut sepanjang turnamen.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-600"
          >
            ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {errorMsg && (
            <div className="rounded-lg bg-red-500/10 p-3 text-xs text-red-400 border border-red-500/20">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-400 border border-emerald-500/20">
              {successMsg}
            </div>
          )}

          {/* Form Tambah Kode Lapangan */}
          <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-white">Tambah Kode Gedung & Lapangan</p>
              <div className="flex rounded-lg bg-slate-800 border border-slate-700 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setMode('batch')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    mode === 'batch' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Buat Cepat (1..N)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    mode === 'single' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Tambah 1 Custom
                </button>
              </div>
            </div>

            {mode === 'batch' ? (
              <form
                onSubmit={handleBatchCreate}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Nama Gedung / Venue
                  </label>
                  <input
                    type="text"
                    value={venueName}
                    onChange={(e) => setVenueName(e.target.value)}
                    required
                    placeholder="Contoh: Panua Badminton Hall"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Jumlah Lapangan
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={courtCount}
                    onChange={(e) => setCourtCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                  >
                    + Generate Kode
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleSingleCreate}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Nama Gedung / Venue
                  </label>
                  <input
                    type="text"
                    value={venueName}
                    onChange={(e) => setVenueName(e.target.value)}
                    required
                    placeholder="Panua Badminton Hall"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Nama Lapangan
                  </label>
                  <input
                    type="text"
                    value={customCourtName}
                    onChange={(e) => setCustomCourtName(e.target.value)}
                    required
                    placeholder="Lapangan 1"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Kode Khusus (Opsional)
                  </label>
                  <input
                    type="text"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                    placeholder="Kosong = Otomatis"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                  >
                    + Tambah
                  </button>
                </div>
              </form>
            )}

            <p className="text-[11px] text-slate-400">
              💡 <strong>Tips:</strong> Pastikan saat mengatur jadwal pertandingan di menu{' '}
              <em>Bagan, Jadwal & Skor</em>, nama lapangan sama persis (mis.{' '}
              <code>Lapangan 1</code>) agar otomatis tampil di TV lapangan tersebut.
            </p>
          </div>

          {/* Daftar Kode Lapangan */}
          {loading ? (
            <p className="text-center text-xs text-slate-400 py-6">Memuat daftar kode TV...</p>
          ) : displays.length === 0 ? (
            <div className="text-center rounded-xl border border-dashed border-slate-700 p-8 text-xs text-slate-400">
              Belum ada kode Layar TV untuk turnamen ini. Gunakan form di atas untuk membuat kode
              Lapangan 1, 2, 3, dst.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedByVenue.map(([vName, items]) => (
                <div
                  key={vName}
                  className="rounded-xl border border-slate-700 bg-slate-900/40 overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-slate-900/80 border-b border-slate-700 flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-300">📍 Gedung: {vName}</span>
                    <span className="text-[11px] text-slate-400">{items.length} lapangan</span>
                  </div>
                  <div className="divide-y divide-slate-700/60">
                    {items.map((d) => (
                      <div
                        key={d.id}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">🏸 {d.court_name}</span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                                d.is_active
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-slate-700 text-slate-400'
                              }`}
                            >
                              {d.is_active ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <code className="rounded-md bg-slate-800 border border-indigo-500/40 px-2.5 py-1 text-xs sm:text-sm font-mono font-bold tracking-wider text-indigo-300 select-all">
                              {d.access_code}
                            </code>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopy(d.id, d.access_code)}
                            className="rounded-lg bg-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-600 transition"
                          >
                            {copiedId === d.id ? '✓ Tersalin' : '📋 Salin'}
                          </button>
                          {d.is_active && (
                            <a
                              href={`/tv?code=${encodeURIComponent(d.access_code)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 transition"
                            >
                              📺 Buka TV
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRegenerateCode(d)}
                            title="Ganti PIN acak baru"
                            className="rounded-lg bg-indigo-600/20 border border-indigo-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-600/30 transition"
                          >
                            🔄 Reset
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleActive(d)}
                            className="rounded-lg bg-slate-700/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-600 transition"
                          >
                            {d.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(d)}
                            className="rounded-lg bg-red-600/10 border border-red-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-red-400 hover:bg-red-600/20 transition"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-700 bg-slate-900/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-600 transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
