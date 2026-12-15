import type {
  CategoryType,
  PaymentStatus,
  RegistrationStatus,
  Tables,
  TournamentFormat,
  TournamentStatus,
} from '@/utils/database.types'

export const CATEGORY_TYPE_LABEL: Record<CategoryType, string> = {
  single: 'Tunggal',
  double: 'Ganda',
  team: 'Beregu',
}

export const TOURNAMENT_FORMAT_LABEL: Record<TournamentFormat, string> = {
  knockout: 'Sistem Gugur',
  group_knockout: 'Fase Grup/Pool + Gugur',
  round_robin: 'Fase Grup/Pool Penuh',
}

export const TOURNAMENT_STATUS_LABEL: Record<TournamentStatus, string> = {
  draft: 'Draft',
  registration: 'Pendaftaran Dibuka',
  ongoing: 'Sedang Berlangsung',
  completed: 'Selesai',
}

export const REGISTRATION_STATUS_LABEL: Record<RegistrationStatus, string> = {
  pending: 'Menunggu Verifikasi',
  verified: 'Terverifikasi',
  returned: 'Dikembalikan (Revisi)',
  rejected: 'Ditolak',
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  paid: 'Lunas',
  unpaid: 'Belum Lunas',
}

export function registrationDisplayName(
  reg: Tables<'registrations'>,
  categoryType: CategoryType | undefined,
  athletesById: Map<string, Tables<'athletes'>>
): string {
  if (categoryType === 'team') {
    return reg.team_name?.trim() || 'Regu Tanpa Nama'
  }
  const a1 = reg.athlete_1_id ? athletesById.get(reg.athlete_1_id) : undefined
  const a2 = reg.athlete_2_id ? athletesById.get(reg.athlete_2_id) : undefined
  if (categoryType === 'double' && a1 && a2) {
    return `${a1.full_name} & ${a2.full_name}`
  }
  return a1?.full_name ?? 'Atlet Tidak Ditemukan'
}
