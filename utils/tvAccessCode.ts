/**
 * Membuat singkatan 2-4 karakter dari nama turnamen / gedung agar kode TV mudah
 * dikenali panitia namun tetap aman karena disertai PIN acak 4 digit.
 *
 * Contoh:
 * - "Kapolres Cup 2026" + "Panua Badminton Hall" + "Lapangan 1" -> "KC26-PBH-L1-4829"
 */
function abbreviateTitle(text: string, fallback: string, maxLen = 4): string {
  const cleaned = text.replace(/[^a-zA-Z0-9\s]/g, ' ').trim()
  if (!cleaned) return fallback
  const words = cleaned.split(/\s+/).filter(Boolean)

  // Ambil 2 digit tahun jika ada di kata terakhir (mis. 2026 -> 26)
  const lastWord = words[words.length - 1] ?? ''
  const yearSuffix = /^\d{4}$/.test(lastWord) ? lastWord.slice(2) : ''
  const nameWords = yearSuffix ? words.slice(0, -1) : words

  if (nameWords.length === 0) return (yearSuffix || fallback).toUpperCase()

  let initials = ''
  if (nameWords.length === 1) {
    initials = nameWords[0].slice(0, yearSuffix ? 2 : maxLen)
  } else {
    initials = nameWords
      .map((w) => w[0])
      .join('')
      .slice(0, yearSuffix ? Math.max(2, maxLen - 2) : maxLen)
  }

  return `${initials}${yearSuffix}`.toUpperCase()
}

function abbreviateCourt(courtName: string): string {
  const trimmed = courtName.trim()
  const numMatch = trimmed.match(/(\d+)/)
  if (numMatch) {
    return `L${numMatch[1]}`
  }
  const letters = trimmed.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase()
  return letters || 'L1'
}

function randomPin4(): string {
  const arr = new Uint32Array(1)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr)
    return String(1000 + (arr[0] % 9000))
  }
  return String(Math.floor(1000 + Math.random() * 9000))
}

export function generateTvAccessCode(
  tournamentTitle: string,
  venueName: string,
  courtName: string
): string {
  const tCode = abbreviateTitle(tournamentTitle, 'TRN', 4)
  const vCode = abbreviateTitle(venueName, 'GOR', 3)
  const cCode = abbreviateCourt(courtName)
  return `${tCode}-${vCode}-${cCode}-${randomPin4()}`
}

export function normalizeCourtName(name: string | null | undefined): string {
  return (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * Mencocokkan `matches.court_name` dengan lapangan yang dikunci pada layar TV.
 * Mendukung pencocokan langsung ("Lapangan 1") maupun format multi-gedung
 * ("Panua Badminton Hall - Lapangan 1").
 */
export function matchBelongsToTvCourt(
  matchCourtName: string | null | undefined,
  tvCourtName: string,
  tvVenueName: string
): boolean {
  const mNorm = normalizeCourtName(matchCourtName)
  if (!mNorm) return false
  const cNorm = normalizeCourtName(tvCourtName)
  if (mNorm === cNorm) return true
  const combined = normalizeCourtName(`${tvVenueName} - ${tvCourtName}`)
  return mNorm === combined
}
