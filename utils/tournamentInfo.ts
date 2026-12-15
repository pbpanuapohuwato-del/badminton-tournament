import type { Json } from '@/utils/database.types'

export type ShuttlecockPolicy = 'included' | 'separate' | 'custom'
export type HtmType = 'free' | 'paid'

export type TournamentPublicInfo = {
  // 1. Identitas & Waktu Pelaksanaan
  poster_url: string
  daily_start_time: string
  venue_address: string
  google_maps_url: string

  // 2. Kategori & Sistem Pertandingan
  events_summary: string
  age_and_level: string
  match_system_and_scoring: string

  // 3. Informasi Pendaftaran
  registration_fee_note: string
  bank_account_info: string
  qris_image_url: string
  participant_requirements: string
  registration_deadline: string
  quota_note: string
  registration_guide: string
  external_registration_url: string
  contact_person_1_name: string
  contact_person_1_phone: string
  contact_person_2_name: string
  contact_person_2_phone: string

  // 4. Teknis & Hadiah
  tm_schedule: string
  tm_location: string
  total_prize_pool: string
  prize_champion_1: string
  prize_champion_2: string
  prize_champion_3: string
  prize_extras: string
  shuttlecock_brand: string
  shuttlecock_policy: ShuttlecockPolicy
  shuttlecock_note: string

  // 5. Informasi Tambahan (Penonton & Umum)
  htm_type: HtmType
  htm_price_note: string
  facilities: string[]
  facilities_note: string
  live_stream_platform: string
  live_stream_url: string
}

export const FACILITY_PRESETS = [
  'Stan Makanan / Bazaar',
  'Area Parkir Luas',
  'Tribun Penonton',
  'Mushola',
  'Toilet & Ruang Ganti',
  'Siaran Live Streaming',
  'Tim Medis / P3K',
  'Area Pemanasan',
] as const

export function emptyTournamentPublicInfo(): TournamentPublicInfo {
  return {
    poster_url: '',
    daily_start_time: '',
    venue_address: '',
    google_maps_url: '',

    events_summary: '',
    age_and_level: '',
    match_system_and_scoring: 'Rally Point 3×21 (Standar BWF / PBSI)',

    registration_fee_note: '',
    bank_account_info: '',
    qris_image_url: '',
    participant_requirements: '',
    registration_deadline: '',
    quota_note: '',
    registration_guide: '',
    external_registration_url: '',
    contact_person_1_name: '',
    contact_person_1_phone: '',
    contact_person_2_name: '',
    contact_person_2_phone: '',

    tm_schedule: '',
    tm_location: '',
    total_prize_pool: '',
    prize_champion_1: '',
    prize_champion_2: '',
    prize_champion_3: '',
    prize_extras: 'Trofi, Medali & Piagam Penghargaan',
    shuttlecock_brand: '',
    shuttlecock_policy: 'included',
    shuttlecock_note: '',

    htm_type: 'free',
    htm_price_note: 'Gratis untuk umum',
    facilities: [],
    facilities_note: '',
    live_stream_platform: '',
    live_stream_url: '',
  }
}

function str(obj: Record<string, unknown>, key: string, fallback = ''): string {
  const val = obj[key]
  return typeof val === 'string' ? val : fallback
}

export function parseTournamentPublicInfo(raw: Json | null | undefined): TournamentPublicInfo {
  const base = emptyTournamentPublicInfo()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base
  }
  const obj = raw as Record<string, unknown>

  const policy = obj.shuttlecock_policy
  const shuttlecockPolicy: ShuttlecockPolicy =
    policy === 'separate' || policy === 'custom' ? policy : 'included'

  const htm = obj.htm_type
  const htmType: HtmType = htm === 'paid' ? 'paid' : 'free'

  const facilities = Array.isArray(obj.facilities)
    ? obj.facilities.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    : []

  return {
    poster_url: str(obj, 'poster_url'),
    daily_start_time: str(obj, 'daily_start_time'),
    venue_address: str(obj, 'venue_address'),
    google_maps_url: str(obj, 'google_maps_url'),

    events_summary: str(obj, 'events_summary'),
    age_and_level: str(obj, 'age_and_level'),
    match_system_and_scoring: str(
      obj,
      'match_system_and_scoring',
      base.match_system_and_scoring
    ),

    registration_fee_note: str(obj, 'registration_fee_note'),
    bank_account_info: str(obj, 'bank_account_info'),
    qris_image_url: str(obj, 'qris_image_url'),
    participant_requirements: str(obj, 'participant_requirements'),
    registration_deadline: str(obj, 'registration_deadline'),
    quota_note: str(obj, 'quota_note'),
    registration_guide: str(obj, 'registration_guide'),
    external_registration_url: str(obj, 'external_registration_url'),
    contact_person_1_name: str(obj, 'contact_person_1_name'),
    contact_person_1_phone: str(obj, 'contact_person_1_phone'),
    contact_person_2_name: str(obj, 'contact_person_2_name'),
    contact_person_2_phone: str(obj, 'contact_person_2_phone'),

    tm_schedule: str(obj, 'tm_schedule'),
    tm_location: str(obj, 'tm_location'),
    total_prize_pool: str(obj, 'total_prize_pool'),
    prize_champion_1: str(obj, 'prize_champion_1'),
    prize_champion_2: str(obj, 'prize_champion_2'),
    prize_champion_3: str(obj, 'prize_champion_3'),
    prize_extras: str(obj, 'prize_extras'),
    shuttlecock_brand: str(obj, 'shuttlecock_brand'),
    shuttlecock_policy: shuttlecockPolicy,
    shuttlecock_note: str(obj, 'shuttlecock_note'),

    htm_type: htmType,
    htm_price_note: str(obj, 'htm_price_note'),
    facilities,
    facilities_note: str(obj, 'facilities_note'),
    live_stream_platform: str(obj, 'live_stream_platform'),
    live_stream_url: str(obj, 'live_stream_url'),
  }
}

export function normalizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function buildWhatsAppUrl(phone: string, tournamentTitle: string): string | null {
  const digits = phone.replace(/[^\d+]/g, '')
  if (!digits) return null
  let normalized = digits.replace(/^\+/, '')
  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`
  }
  const text = encodeURIComponent(
    `Halo panitia, saya ingin bertanya mengenai turnamen ${tournamentTitle}.`
  )
  return `https://wa.me/${normalized}?text=${text}`
}

export function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return '-'
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate)
  if (Number.isNaN(d.getTime())) return isoDate
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d)
}

export function formatRupiah(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return '-'
  if (amount === 0) return 'Gratis'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export const SHUTTLECOCK_POLICY_LABEL: Record<ShuttlecockPolicy, string> = {
  included: 'Sudah termasuk biaya pendaftaran',
  separate: 'Dibayar terpisah per pertandingan',
  custom: 'Sesuai ketentuan panitia',
}
