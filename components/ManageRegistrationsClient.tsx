'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import * as XLSX from 'xlsx'
import { createClient } from '@/utils/supabase/client'
import type { Gender, PaymentStatus, Tables, TablesInsert } from '@/utils/database.types'
import {
  CATEGORY_TYPE_LABEL,
  PAYMENT_STATUS_LABEL,
  TOURNAMENT_FORMAT_LABEL,
  registrationDisplayName,
} from '@/utils/tournamentHelpers'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'

type AdminTab = 'verified' | 'queue' | 'pb_accounts'
type QueueFilter = 'pending' | 'returned' | 'rejected'

type PbAccountRow = {
  id: string
  email: string | null
  full_name: string
  phone: string | null
  club_name: string | null
  club_pbsi_id: string | null
  club_logo_url: string | null
  avatar_url: string | null
  account_status: string
  account_verification_note: string | null
  club_scope: string
  origin_region: string | null
  created_at: string
}

type QuickAthleteDraft = {
  mode: 'existing' | 'new'
  existingId: string
  fullName: string
  gender: Gender
  birthDate: string
  clubName: string
  pbsiId: string
  nik: string
}

const emptyAthleteDraft = (): QuickAthleteDraft => ({
  mode: 'existing',
  existingId: '',
  fullName: '',
  gender: 'M',
  birthDate: '2005-01-01',
  clubName: '',
  pbsiId: '',
  nik: '',
})

type ImportPreviewItem = {
  p1: TablesInsert<'athletes'>
  p2?: TablesInsert<'athletes'>
}

function normalizeExcelDate(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10)
  }
  if (typeof val === 'number' && val > 1000) {
    // Excel serial date (epoch 1899-12-30)
    const utcMs = Math.round((val - 25569) * 86400 * 1000)
    const d = new Date(utcMs)
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  }
  const s = String(val ?? '').trim()
  if (!s) return '2005-01-01'
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
  }
  return '2005-01-01'
}

async function fetchRegistrationBundle(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  isSuperAdmin: boolean
) {
  const [tourRaw, taRes, catRes, regRes, athRes, tmRes, pbRes] = await Promise.all([
    supabase.from('tournaments').select('*').order('start_date', { ascending: true }),
    isSuperAdmin
      ? Promise.resolve({ data: [] as Tables<'tournament_admins'>[], error: null })
      : supabase.from('tournament_admins').select('*').eq('user_id', userId),
    supabase.from('categories').select('*').order('name', { ascending: true }),
    supabase.from('registrations').select('*').order('created_at', { ascending: false }),
    supabase.from('athletes').select('*').order('full_name', { ascending: true }),
    supabase.from('team_members').select('*'),
    supabase.rpc('admin_list_pb_accounts'),
  ])

  const assignedIds = new Set((taRes.data ?? []).map((a) => a.tournament_id))
  const filteredTours = (tourRaw.data ?? []).filter(
    (t) => isSuperAdmin || t.created_by === userId || assignedIds.has(t.id)
  )

  return {
    tourRes: { data: filteredTours, error: tourRaw.error ?? taRes.error },
    catRes,
    regRes,
    athRes,
    tmRes,
    pbRes,
  }
}

export default function ManageRegistrationsClient({
  backHref,
  userId,
  isSuperAdmin,
}: {
  backHref: string
  userId: string
  isSuperAdmin: boolean
}) {
  const [tournaments, setTournaments] = useState<Tables<'tournaments'>[]>([])
  const [categories, setCategories] = useState<Tables<'categories'>[]>([])
  const [registrations, setRegistrations] = useState<Tables<'registrations'>[]>([])
  const [athletes, setAthletes] = useState<Tables<'athletes'>[]>([])
  const [teamMembers, setTeamMembers] = useState<Tables<'team_members'>[]>([])
  const [pbAccounts, setPbAccounts] = useState<PbAccountRow[]>([])
  const [pbFilter, setPbFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending')
  const [pbSearch, setPbSearch] = useState('')
  const [pbRejectTarget, setPbRejectTarget] = useState<PbAccountRow | null>(null)
  const [pbRejectNote, setPbRejectNote] = useState('')

  const [activeTab, setActiveTab] = useState<AdminTab>('verified')
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('pending')
  const [filterCategoryId, setFilterCategoryId] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Modal Input Langsung Admin
  const [showModal, setShowModal] = useState(false)
  const [categoryId, setCategoryId] = useState('')
  const [markPaid, setMarkPaid] = useState(true)
  const [p1, setP1] = useState<QuickAthleteDraft>(emptyAthleteDraft)
  const [p2, setP2] = useState<QuickAthleteDraft>(emptyAthleteDraft)
  const [teamName, setTeamName] = useState('')
  const [teamClub, setTeamClub] = useState('')
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [quickMemberName, setQuickMemberName] = useState('')
  const [quickMemberGender, setQuickMemberGender] = useState<Gender>('M')
  const [quickMemberBirthDate, setQuickMemberBirthDate] = useState('2005-01-01')
  const [quickMemberPbsi, setQuickMemberPbsi] = useState('')
  const [quickMemberNik, setQuickMemberNik] = useState('')

  // Modal Kembalikan / Tolak Pendaftaran Mandiri dengan Catatan Verifikator
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null)
  const [rejectAction, setRejectAction] = useState<'returned' | 'rejected'>('rejected')
  const [rejectionReason, setRejectionReason] = useState('')
  const [inspectReg, setInspectReg] = useState<Tables<'registrations'> | null>(null)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)

  // Modal Import Excel (khusus Super Admin)
  const [showImportModal, setShowImportModal] = useState(false)
  const [importTargetCatId, setImportTargetCatId] = useState<string>('master_only')
  const [importItems, setImportItems] = useState<ImportPreviewItem[]>([])
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [importing, setImporting] = useState(false)

  const router = useRouter()
  const supabase = createClient()

  const applyBundle = useCallback(
    (res: Awaited<ReturnType<typeof fetchRegistrationBundle>>) => {
      const errors: string[] = []
      if (res.tourRes.error) errors.push(res.tourRes.error.message)
      if (res.catRes.error) errors.push(res.catRes.error.message)
      if (res.regRes.error) errors.push(res.regRes.error.message)
      if (res.athRes.error) errors.push(res.athRes.error.message)
      if (res.tmRes.error) errors.push(res.tmRes.error.message)

      if (errors.length > 0) {
        setErrorMsg(`Gagal memuat data: ${errors.join(' | ')}`)
      }

      const tours = res.tourRes.data ?? []
      const allowedTourIds = new Set(tours.map((t) => t.id))
      const cats = (res.catRes.data ?? []).filter(
        (c) => isSuperAdmin || allowedTourIds.has(c.tournament_id)
      )
      const allowedCatIds = new Set(cats.map((c) => c.id))
      const regs = (res.regRes.data ?? []).filter((r) => allowedCatIds.has(r.category_id))

      setTournaments(tours)
      setCategories(cats)
      setRegistrations(regs)
      setAthletes(res.athRes.data ?? [])
      setTeamMembers(res.tmRes.data ?? [])
      setPbAccounts((res.pbRes.data ?? []) as PbAccountRow[])
      setCategoryId((prev) => prev || (cats[0]?.id ?? ''))
      setLoading(false)
    },
    [isSuperAdmin]
  )

  useEffect(() => {
    let active = true
    void fetchRegistrationBundle(supabase, userId, isSuperAdmin).then((res) => {
      if (active) applyBundle(res)
    })
    return () => {
      active = false
    }
  }, [supabase, userId, isSuperAdmin, applyBundle])

  const refresh = () => {
    void fetchRegistrationBundle(supabase, userId, isSuperAdmin).then(applyBundle)
  }

  const athletesById = useMemo(
    () => new Map(athletes.map((a) => [a.id, a])),
    [athletes]
  )
  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  )
  const tournamentsById = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t])),
    [tournaments]
  )
  const teamMembersByRegId = useMemo(() => {
    const map = new Map<string, Tables<'team_members'>[]>()
    for (const tm of teamMembers) {
      const list = map.get(tm.registration_id) ?? []
      list.push(tm)
      map.set(tm.registration_id, list)
    }
    return map
  }, [teamMembers])

  const pendingQueueCount = useMemo(
    () =>
      registrations.filter((r) => r.source === 'self' && (r.status ?? 'pending') === 'pending')
        .length,
    [registrations]
  )

  const pendingPbCount = useMemo(
    () => pbAccounts.filter((p) => p.account_status === 'pending').length,
    [pbAccounts]
  )

  const filteredPbAccounts = useMemo(() => {
    const q = pbSearch.trim().toLowerCase()
    return pbAccounts.filter((p) => {
      if (pbFilter !== 'all' && p.account_status !== pbFilter) return false
      if (!q) return true
      return (
        (p.club_name ?? '').toLowerCase().includes(q) ||
        p.full_name.toLowerCase().includes(q) ||
        (p.email ?? '').toLowerCase().includes(q) ||
        (p.phone ?? '').toLowerCase().includes(q) ||
        (p.club_pbsi_id ?? '').toLowerCase().includes(q)
      )
    })
  }, [pbAccounts, pbFilter, pbSearch])

  const selectedModalCategory = categoriesById.get(categoryId)

  const openDirectModal = () => {
    setErrorMsg('')
    setSuccessMsg('')
    const firstId =
      filterCategoryId !== 'all' ? filterCategoryId : (categories[0]?.id ?? '')
    setCategoryId(firstId)
    setMarkPaid(true)
    const defaultAthleteId = athletes[0]?.id ?? ''
    setP1({
      ...emptyAthleteDraft(),
      mode: athletes.length > 0 ? 'existing' : 'new',
      existingId: defaultAthleteId,
    })
    setP2({
      ...emptyAthleteDraft(),
      mode: athletes.length > 1 ? 'existing' : 'new',
      existingId: athletes[1]?.id ?? defaultAthleteId,
    })
    setTeamName('')
    setTeamClub('')
    setSelectedMemberIds([])
    setQuickMemberName('')
    setShowModal(true)
  }

  const resolveAthleteId = async (draft: QuickAthleteDraft): Promise<string> => {
    if (draft.mode === 'existing') {
      if (!draft.existingId) throw new Error('Pilih atlet terlebih dahulu.')
      return draft.existingId
    }
    if (!draft.fullName.trim()) {
      throw new Error('Nama lengkap atlet baru wajib diisi.')
    }
    if (!draft.pbsiId.trim() && !draft.nik.trim()) {
      throw new Error('Wajib mengisi minimal salah satu: ID PBSI atau NIK.')
    }
    const { data, error } = await supabase
      .from('athletes')
      .insert({
        full_name: draft.fullName.trim(),
        gender: draft.gender,
        birth_date: draft.birthDate,
        club_name: draft.clubName.trim() || null,
        pbsi_id: draft.pbsiId.trim() || null,
        nik: draft.nik.trim() || null,
        created_by: userId,
      })
      .select('id')
      .single()

    if (error || !data) {
      throw new Error(error?.message ?? 'Gagal menyimpan data atlet baru.')
    }
    return data.id
  }

  const handleQuickAddTeamAthlete = async () => {
    if (!quickMemberName.trim()) return
    if (!quickMemberPbsi.trim() && !quickMemberNik.trim()) {
      setErrorMsg('Wajib mengisi minimal salah satu: ID PBSI atau NIK untuk atlet baru.')
      return
    }
    setErrorMsg('')
    const { data, error } = await supabase
      .from('athletes')
      .insert({
        full_name: quickMemberName.trim(),
        gender: quickMemberGender,
        birth_date: quickMemberBirthDate,
        club_name: teamClub.trim() || null,
        pbsi_id: quickMemberPbsi.trim() || null,
        nik: quickMemberNik.trim() || null,
        created_by: userId,
      })
      .select('*')
      .single()

    if (error || !data) {
      setErrorMsg(`Gagal menambah atlet ke daftar: ${error?.message ?? ''}`)
      return
    }

    setAthletes((prev) => [...prev, data].sort((a, b) => a.full_name.localeCompare(b.full_name)))
    setSelectedMemberIds((prev) => [...prev, data.id])
    setQuickMemberName('')
    setQuickMemberPbsi('')
    setQuickMemberNik('')
  }

  const handleAdminDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedModalCategory) return

    setSubmitting(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      const paymentStatus: PaymentStatus = markPaid ? 'paid' : 'unpaid'

      if (selectedModalCategory.type === 'team') {
        if (!teamName.trim()) {
          throw new Error('Nama regu wajib diisi.')
        }
        if (selectedMemberIds.length === 0) {
          throw new Error('Pilih minimal 1 atlet anggota regu.')
        }

        const { data: regData, error: regError } = await supabase
          .from('registrations')
          .insert({
            category_id: categoryId,
            team_name: teamName.trim(),
            club_name: teamClub.trim() || null,
            source: 'admin',
            status: 'verified',
            payment_status: paymentStatus,
            submitted_by: userId,
            verified_by: userId,
          })
          .select('id')
          .single()

        if (regError || !regData) {
          throw new Error(regError?.message ?? 'Gagal mendaftarkan regu.')
        }

        const { error: tmError } = await supabase.from('team_members').insert(
          selectedMemberIds.map((athleteId) => ({
            registration_id: regData.id,
            athlete_id: athleteId,
          }))
        )

        if (tmError) {
          throw new Error(`Regu tersimpan tetapi gagal menyimpan anggota: ${tmError.message}`)
        }
      } else {
        const athlete1Id = await resolveAthleteId(p1)
        const athlete2Id =
          selectedModalCategory.type === 'double' ? await resolveAthleteId(p2) : null

        if (athlete2Id && athlete1Id === athlete2Id) {
          throw new Error('Pemain 1 dan Pemain 2 untuk nomor ganda harus berbeda.')
        }

        const a1Club = athletesById.get(athlete1Id)?.club_name ?? p1.clubName.trim()

        const { error } = await supabase.from('registrations').insert({
          category_id: categoryId,
          athlete_1_id: athlete1Id,
          athlete_2_id: athlete2Id,
          club_name: a1Club || null,
          source: 'admin',
          status: 'verified',
          payment_status: paymentStatus,
          submitted_by: userId,
          verified_by: userId,
        })

        if (error) {
          throw new Error(error.message)
        }
      }

      setShowModal(false)
      setSuccessMsg('Peserta berhasil didaftarkan langsung sebagai Peserta Sah.')
      setActiveTab('verified')
      refresh()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mendaftarkan peserta.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleApprove = async (id: string) => {
    setErrorMsg('')
    setSuccessMsg('')
    const { error } = await supabase
      .from('registrations')
      .update({
        status: 'verified',
        verified_by: userId,
        verified_at: new Date().toISOString(),
        rejection_reason: null,
      })
      .eq('id', id)

    if (error) {
      setErrorMsg(`Gagal memverifikasi: ${error.message}`)
      return
    }
    setSuccessMsg('Pendaftaran mandiri disetujui dan dipindahkan ke Peserta Sah.')
    refresh()
  }

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectTargetId) return
    setSubmitting(true)
    setErrorMsg('')

    const defaultMsg =
      rejectAction === 'returned'
        ? 'Berkas dikembalikan untuk diperbaiki oleh PB.'
        : 'Ditolak oleh panitia.'

    const { error } = await supabase
      .from('registrations')
      .update({
        status: rejectAction,
        rejection_reason: rejectionReason.trim() || defaultMsg,
      })
      .eq('id', rejectTargetId)

    setSubmitting(false)

    if (error) {
      setErrorMsg(`Gagal memperbarui status pendaftaran: ${error.message}`)
      return
    }

    setRejectTargetId(null)
    setRejectionReason('')
    setSuccessMsg(
      rejectAction === 'returned'
        ? 'Pendaftaran dikembalikan ke PB beserta catatan verifikator untuk diperbaiki.'
        : 'Pendaftaran ditandai ditolak beserta catatan verifikator.'
    )
    refresh()
  }

  const handleApprovePbAccount = async (pb: PbAccountRow) => {
    setErrorMsg('')
    setSuccessMsg('')
    const { error } = await supabase
      .from('profiles')
      .update({
        account_status: 'approved',
        account_verification_note: null,
      })
      .eq('id', pb.id)

    if (error) {
      setErrorMsg(`Gagal menyetujui akun PB: ${error.message}`)
      return
    }
    setSuccessMsg(`Akun ${pb.club_name || pb.full_name} berhasil diverifikasi dan diaktifkan!`)
    refresh()
  }

  const handleRejectPbSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pbRejectTarget) return
    setSubmitting(true)
    setErrorMsg('')

    const { error } = await supabase
      .from('profiles')
      .update({
        account_status: 'rejected',
        account_verification_note:
          pbRejectNote.trim() || 'Pendaftaran akun PB ditolak oleh panitia.',
      })
      .eq('id', pbRejectTarget.id)

    setSubmitting(false)

    if (error) {
      setErrorMsg(`Gagal menolak akun PB: ${error.message}`)
      return
    }
    setPbRejectTarget(null)
    setPbRejectNote('')
    setSuccessMsg('Akun PB ditandai ditolak beserta catatan verifikator.')
    refresh()
  }

  const handleTogglePayment = async (reg: Tables<'registrations'>) => {
    const nextPayment: PaymentStatus = reg.payment_status === 'paid' ? 'unpaid' : 'paid'
    const { error } = await supabase
      .from('registrations')
      .update({ payment_status: nextPayment })
      .eq('id', reg.id)

    if (error) {
      setErrorMsg(`Gagal mengubah status bayar: ${error.message}`)
    } else {
      refresh()
    }
  }

  const importTargetCategory =
    importTargetCatId === 'master_only' ? undefined : categoriesById.get(importTargetCatId)

  const handleDownloadTemplate = () => {
    const isDoubleTarget = importTargetCategory?.type === 'double'
    const sample = isDoubleTarget
      ? [
          {
            player_1_name: 'Budi Santoso',
            player_1_gender: 'M',
            player_1_birth_date: '2005-08-17',
            player_1_club: 'PB Panua',
            player_1_pbsi_id: '191082103',
            player_1_nik: '',
            player_2_name: 'Andi Wijaya',
            player_2_gender: 'M',
            player_2_birth_date: '2005-05-12',
            player_2_club: 'PB Panua',
            player_2_pbsi_id: '191082104',
            player_2_nik: '',
          },
        ]
      : [
          {
            full_name: 'Budi Santoso',
            gender: 'M',
            birth_date: '2005-08-17',
            club_name: 'PB Panua',
            pbsi_id: '191082103',
            nik: '',
            nickname: 'Budi',
            birth_place: 'Pohuwato',
          },
        ]
    const ws = XLSX.utils.json_to_sheet(sample)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, isDoubleTarget ? 'PasanganGanda' : 'Atlet')
    XLSX.writeFile(
      wb,
      isDoubleTarget ? 'template-import-ganda.xlsx' : 'template-import-atlet.xlsx'
    )
  }

  const handleExcelFile = async (file: File) => {
    setImportErrors([])
    setImportItems([])
    try {
      const buf = await file.arrayBuffer()
      const wb = XLSX.read(buf, { type: 'array', cellDates: true })
      const sheet = wb.Sheets[wb.SheetNames[0]]
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })

      const valid: ImportPreviewItem[] = []
      const errs: string[] = []
      const isDoubleTarget = importTargetCategory?.type === 'double'

      const parseGender = (v: unknown): Gender => {
        const s = String(v ?? 'M').trim().toUpperCase()
        return s === 'F' || s === 'P' || s === 'PUTRI' ? 'F' : 'M'
      }

      raw.forEach((row, idx) => {
        const line = idx + 2
        if (isDoubleTarget) {
          const p1Name = String(row.player_1_name ?? row['Nama Pemain 1'] ?? '').trim()
          const p1Pbsi = String(row.player_1_pbsi_id ?? row['ID PBSI 1'] ?? '').trim() || null
          const p1Nik = String(row.player_1_nik ?? row['NIK 1'] ?? '').trim() || null
          const p2Name = String(row.player_2_name ?? row['Nama Pemain 2'] ?? '').trim()
          const p2Pbsi = String(row.player_2_pbsi_id ?? row['ID PBSI 2'] ?? '').trim() || null
          const p2Nik = String(row.player_2_nik ?? row['NIK 2'] ?? '').trim() || null

          if (!p1Name || !p2Name) {
            errs.push(`Baris ${line}: Nama Pemain 1 & Pemain 2 wajib diisi.`)
            return
          }
          if ((!p1Pbsi && !p1Nik) || (!p2Pbsi && !p2Nik)) {
            errs.push(`Baris ${line}: Pemain 1 & 2 masing-masing wajib isi ID PBSI atau NIK.`)
            return
          }

          valid.push({
            p1: {
              full_name: p1Name,
              gender: parseGender(row.player_1_gender ?? row['Gender 1']),
              birth_date: normalizeExcelDate(row.player_1_birth_date ?? row['Tgl Lahir 1']),
              club_name: String(row.player_1_club ?? row['Klub 1'] ?? '').trim() || null,
              pbsi_id: p1Pbsi,
              nik: p1Nik,
              created_by: userId,
            },
            p2: {
              full_name: p2Name,
              gender: parseGender(row.player_2_gender ?? row['Gender 2']),
              birth_date: normalizeExcelDate(row.player_2_birth_date ?? row['Tgl Lahir 2']),
              club_name: String(row.player_2_club ?? row['Klub 2'] ?? '').trim() || null,
              pbsi_id: p2Pbsi,
              nik: p2Nik,
              created_by: userId,
            },
          })
        } else {
          const fullName = String(row.full_name ?? row['Nama Lengkap'] ?? '').trim()
          const pbsiId = String(row.pbsi_id ?? row['ID PBSI'] ?? '').trim() || null
          const nik = String(row.nik ?? row['NIK'] ?? '').trim() || null

          if (!fullName) {
            errs.push(`Baris ${line}: Nama lengkap kosong.`)
            return
          }
          if (!pbsiId && !nik) {
            errs.push(`Baris ${line} (${fullName}): Wajib isi ID PBSI atau NIK.`)
            return
          }

          valid.push({
            p1: {
              full_name: fullName,
              gender: parseGender(row.gender ?? row['Jenis Kelamin']),
              birth_date: normalizeExcelDate(row.birth_date ?? row['Tanggal Lahir']),
              club_name: String(row.club_name ?? row['Nama PB'] ?? '').trim() || null,
              pbsi_id: pbsiId,
              nik,
              nickname: String(row.nickname ?? row['Nama Panggilan'] ?? '').trim() || null,
              birth_place: String(row.birth_place ?? row['Tempat Lahir'] ?? '').trim() || null,
              created_by: userId,
            },
          })
        }
      })

      setImportItems(valid)
      setImportErrors(errs)
    } catch (err) {
      setImportErrors([
        err instanceof Error ? err.message : 'Gagal membaca file Excel.',
      ])
    }
  }

  const upsertOrFindAthlete = async (
    payload: TablesInsert<'athletes'>
  ): Promise<{ id?: string; error?: string }> => {
    const { data, error } = await supabase
      .from('athletes')
      .insert(payload)
      .select('id')
      .single()

    if (data?.id) return { id: data.id }

    if (error?.code === '23505') {
      // Cari atlet yang sudah ada berdasarkan ID PBSI atau NIK
      if (payload.pbsi_id) {
        const { data: existing } = await supabase
          .from('athletes')
          .select('id')
          .ilike('pbsi_id', payload.pbsi_id.trim())
          .maybeSingle()
        if (existing?.id) return { id: existing.id }
      }
      if (payload.nik) {
        const { data: existing } = await supabase
          .from('athletes')
          .select('id')
          .eq('nik', payload.nik.trim())
          .maybeSingle()
        if (existing?.id) return { id: existing.id }
      }
    }

    return { error: error?.message ?? 'Gagal menyimpan atlet.' }
  }

  const handleExecuteImport = async () => {
    if (importItems.length === 0) return
    setImporting(true)
    setErrorMsg('')
    setSuccessMsg('')

    let inserted = 0
    let skipped = 0
    let lastErr = ''

    for (const item of importItems) {
      const r1 = await upsertOrFindAthlete(item.p1)
      if (!r1.id) {
        skipped += 1
        lastErr = r1.error ?? lastErr
        continue
      }

      if (importTargetCategory) {
        let r2Id: string | null = null
        if (importTargetCategory.type === 'double' && item.p2) {
          const r2 = await upsertOrFindAthlete(item.p2)
          if (!r2.id) {
            skipped += 1
            lastErr = r2.error ?? lastErr
            continue
          }
          r2Id = r2.id
        }

        const { error: regErr } = await supabase.from('registrations').insert({
          category_id: importTargetCategory.id,
          athlete_1_id: r1.id,
          athlete_2_id: r2Id,
          club_name: item.p1.club_name ?? null,
          source: 'admin',
          status: 'verified',
          payment_status: 'paid',
          submitted_by: userId,
          verified_by: userId,
        })

        if (regErr) {
          skipped += 1
          lastErr = regErr.message
          continue
        }
      }

      inserted += 1
    }

    setImporting(false)
    setShowImportModal(false)
    setImportItems([])
    setImportErrors([])
    if (inserted === 0 && lastErr) {
      setErrorMsg(`Import gagal: ${lastErr}`)
    } else {
      setSuccessMsg(
        `Import selesai: ${inserted} berhasil${
          skipped > 0 ? `, ${skipped} dilewati (${lastErr || 'duplikat/tidak valid'})` : ''
        }.`
      )
    }
    refresh()
  }

  const handleDelete = (id: string) => {
    setConfirmDialog({
      title: 'Hapus Pendaftaran?',
      message: 'Data pendaftaran peserta ini akan dihapus dari turnamen.',
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('registrations').delete().eq('id', id)
        if (error) {
          setErrorMsg(`Gagal menghapus: ${error.message}`)
        } else {
          refresh()
        }
      },
    })
  }

  const visibleRegistrations = registrations.filter((r) => {
    if (filterCategoryId !== 'all' && r.category_id !== filterCategoryId) return false
    if (activeTab === 'verified') {
      return (r.status ?? 'pending') === 'verified'
    }
    return r.source === 'self' && (r.status ?? 'pending') === queueFilter
  })

  const renderAthleteInputs = (
    label: string,
    draft: QuickAthleteDraft,
    setDraft: React.Dispatch<React.SetStateAction<QuickAthleteDraft>>
  ) => (
    <div className="border-t border-slate-700 pt-3 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-indigo-400">{label}</span>
        <div className="flex rounded-md bg-slate-900 border border-slate-700 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, mode: 'existing' }))}
            className={`px-2 py-1 rounded ${
              draft.mode === 'existing' ? 'bg-indigo-600 text-white' : 'text-slate-400'
            }`}
          >
            Pilih Atlet
          </button>
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, mode: 'new' }))}
            className={`px-2 py-1 rounded ${
              draft.mode === 'new' ? 'bg-indigo-600 text-white' : 'text-slate-400'
            }`}
          >
            + Atlet Baru
          </button>
        </div>
      </div>

      {draft.mode === 'existing' ? (
        <select
          value={draft.existingId}
          onChange={(e) => setDraft((d) => ({ ...d, existingId: e.target.value }))}
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
        >
          {athletes.length === 0 ? (
            <option value="">Belum ada data atlet — pilih &quot;+ Atlet Baru&quot;</option>
          ) : (
            athletes.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name} ({a.gender === 'M' ? 'Putra' : 'Putri'}
                {a.club_name ? ` • ${a.club_name}` : ''})
              </option>
            ))
          )}
        </select>
      ) : (
        <div className="space-y-2.5 bg-slate-900/50 p-3 rounded-lg border border-slate-700/70">
          <input
            type="text"
            value={draft.fullName}
            onChange={(e) => setDraft((d) => ({ ...d, fullName: e.target.value }))}
            placeholder="Nama Lengkap Atlet"
            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={draft.gender}
              onChange={(e) => setDraft((d) => ({ ...d, gender: e.target.value as Gender }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="M">Putra (M)</option>
              <option value="F">Putri (F)</option>
            </select>
            <input
              type="date"
              value={draft.birthDate}
              onChange={(e) => setDraft((d) => ({ ...d, birthDate: e.target.value }))}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={draft.clubName}
            onChange={(e) => setDraft((d) => ({ ...d, clubName: e.target.value }))}
            placeholder="Asal Klub (Opsional, mis: PB Panua)"
            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={draft.pbsiId}
              onChange={(e) => setDraft((d) => ({ ...d, pbsiId: e.target.value }))}
              placeholder="ID PBSI (jika ada)"
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="text"
              value={draft.nik}
              onChange={(e) => setDraft((d) => ({ ...d, nik: e.target.value }))}
              placeholder="NIK (wajib jika tanpa PBSI)"
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-900 text-white p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-8 bg-slate-800 p-6 rounded-xl border border-slate-700">
          <div>
            <button
              onClick={() => router.push(backHref)}
              className="text-xs text-indigo-400 hover:underline mb-1 inline-block"
            >
              ← Kembali ke Dashboard
            </button>
            <h1 className="text-2xl font-bold">Pendaftaran & Verifikasi Peserta</h1>
            <p className="text-slate-400 text-sm">
              Input admin langsung masuk ke Peserta Sah tanpa verifikasi. Pendaftar mandiri diverifikasi di tab Antrean.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setImportItems([])
                  setImportErrors([])
                  setShowImportModal(true)
                }}
                className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition"
              >
                📥 Import Atlet (Excel)
              </button>
            )}
            <button
              onClick={openDirectModal}
              disabled={categories.length === 0}
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
            >
              + Input Peserta Langsung
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 border border-red-500/20">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mb-6 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400 border border-emerald-500/20">
            {successMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('verified')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'verified'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
              }`}
            >
              Peserta Sah ({registrations.filter((r) => (r.status ?? 'pending') === 'verified').length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition flex items-center gap-2 ${
                activeTab === 'queue'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
              }`}
            >
              <span>Antrean Verifikasi Peserta</span>
              {pendingQueueCount > 0 && (
                <span className="rounded-full bg-amber-500 text-slate-950 px-2 py-0.5 text-xs font-bold">
                  {pendingQueueCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pb_accounts')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition flex items-center gap-2 ${
                activeTab === 'pb_accounts'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
              }`}
            >
              <span>🏢 Verifikasi Akun PB</span>
              {pendingPbCount > 0 && (
                <span className="rounded-full bg-amber-500 text-slate-950 px-2 py-0.5 text-xs font-bold">
                  {pendingPbCount}
                </span>
              )}
            </button>
          </div>

          {activeTab !== 'pb_accounts' ? (
            <div className="flex flex-wrap items-center gap-3">
              {activeTab === 'queue' && (
                <select
                  value={queueFilter}
                  onChange={(e) => setQueueFilter(e.target.value as QueueFilter)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="pending">Menunggu Verifikasi</option>
                  <option value="returned">Dikembalikan (Revisi)</option>
                  <option value="rejected">Riwayat Ditolak</option>
                </select>
              )}

              <select
                value={filterCategoryId}
                onChange={(e) => setFilterCategoryId(e.target.value)}
                className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {tournamentsById.get(c.tournament_id)?.title ?? '-'}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={pbSearch}
                onChange={(e) => setPbSearch(e.target.value)}
                placeholder="Cari PB / Official / WA..."
                className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <select
                value={pbFilter}
                onChange={(e) =>
                  setPbFilter(e.target.value as 'all' | 'pending' | 'approved' | 'rejected')
                }
                className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="pending">Menunggu Verifikasi ({pendingPbCount})</option>
                <option value="approved">Disetujui</option>
                <option value="rejected">Ditolak</option>
                <option value="all">Semua Akun PB ({pbAccounts.length})</option>
              </select>
            </div>
          )}
        </div>

        {activeTab === 'pb_accounts' ? (
          loading ? (
            <p className="text-center text-slate-400 py-10">Memuat data akun PB...</p>
          ) : filteredPbAccounts.length === 0 ? (
            <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
              Tidak ada akun PB pada filter ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredPbAccounts.map((pb) => {
                const digits = (pb.phone ?? '').replace(/[^\d+]/g, '').replace(/^\+/, '')
                const waPhone = digits.startsWith('0') ? `62${digits.slice(1)}` : digits
                return (
                  <div
                    key={pb.id}
                    className="bg-slate-800 p-5 rounded-xl border border-slate-700 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {pb.club_logo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={pb.club_logo_url}
                              alt={pb.club_name || 'Logo PB'}
                              className="w-12 h-12 rounded-xl object-cover bg-white border border-slate-600 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-sm font-bold text-indigo-300 shrink-0">
                              PB
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-white truncate">
                              {pb.club_name || '(Nama PB belum diisi)'}
                            </h3>
                            <p className="text-xs text-slate-400 truncate">
                              ID PBSI: {pb.club_pbsi_id || '-'}
                            </p>
                            <span
                              className={`mt-1 inline-block text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                                pb.club_scope === 'external_guest'
                                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                  : pb.club_scope === 'pohuwato_non_member'
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                    : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                              }`}
                            >
                              {pb.club_scope === 'external_guest'
                                ? `✈️ PB Tamu • ${pb.origin_region || 'Luar Daerah'}`
                                : pb.club_scope === 'pohuwato_non_member'
                                  ? '🏸 Lokal Pohuwato (Non-Anggota)'
                                  : '🏛️ Anggota PBSI Pohuwato'}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 text-[11px] px-2.5 py-0.5 rounded-full font-semibold border ${
                            pb.account_status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : pb.account_status === 'rejected'
                                ? 'bg-red-500/15 text-red-400 border-red-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {pb.account_status === 'approved'
                            ? 'Disetujui'
                            : pb.account_status === 'rejected'
                              ? 'Ditolak'
                              : 'Menunggu'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 bg-slate-900/50 p-3 rounded-lg border border-slate-700/60 text-xs">
                        {pb.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={pb.avatar_url}
                            alt={pb.full_name}
                            className="w-10 h-10 rounded-full object-cover border border-slate-600 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
                            {pb.full_name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5 text-slate-300">
                          <p className="font-semibold text-white truncate">
                            Official: {pb.full_name}
                          </p>
                          <p className="truncate">Email: {pb.email || '-'}</p>
                          <p>
                            WA / HP: {pb.phone || '-'}{' '}
                            {waPhone && (
                              <a
                                href={`https://wa.me/${waPhone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-400 hover:underline ml-1"
                              >
                                (Chat WA)
                              </a>
                            )}
                          </p>
                        </div>
                      </div>

                      {pb.account_verification_note && (
                        <p className="text-xs text-red-400">
                          📝 <strong>Catatan Verifikator:</strong> {pb.account_verification_note}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-700 pt-3">
                      {pb.account_status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void handleApprovePbAccount(pb)}
                          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                        >
                          ✓ Setujui Akun PB
                        </button>
                      )}
                      {pb.account_status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPbRejectTarget(pb)
                            setPbRejectNote(pb.account_verification_note ?? '')
                          }}
                          className="rounded-lg bg-red-600/15 border border-red-500/30 px-3.5 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/25 transition"
                        >
                          ✕ Tolak Akun PB
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        ) : categories.length === 0 && !loading ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            Buat kategori pertandingan terlebih dahulu sebelum mendaftarkan peserta.
          </div>
        ) : loading ? (
          <p className="text-center text-slate-400 py-10">Memuat data pendaftaran...</p>
        ) : visibleRegistrations.length === 0 ? (
          <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
            {activeTab === 'verified'
              ? 'Belum ada peserta sah di filter ini.'
              : queueFilter === 'pending'
                ? 'Tidak ada pendaftaran mandiri yang menunggu verifikasi.'
                : queueFilter === 'returned'
                  ? 'Tidak ada pendaftaran yang sedang dikembalikan untuk revisi.'
                  : 'Tidak ada pendaftaran yang ditolak.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {visibleRegistrations.map((reg) => {
              const cat = categoriesById.get(reg.category_id)
              const tour = cat ? tournamentsById.get(cat.tournament_id) : undefined
              const displayName = registrationDisplayName(reg, cat?.type, athletesById)
              const a1 = reg.athlete_1_id ? athletesById.get(reg.athlete_1_id) : undefined
              const a2 = reg.athlete_2_id ? athletesById.get(reg.athlete_2_id) : undefined
              const members = teamMembersByRegId.get(reg.id) ?? []

              return (
                <div
                  key={reg.id}
                  className="bg-slate-800 p-6 rounded-xl border border-slate-700 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <h3 className="text-lg font-bold text-white">{displayName}</h3>
                      <div className="flex gap-1.5 shrink-0">
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                          {cat ? CATEGORY_TYPE_LABEL[cat.type] : '-'}
                        </span>
                        <span
                          className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium border ${
                            reg.source === 'admin'
                              ? 'bg-sky-500/10 text-sky-300 border-sky-500/20'
                              : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                          }`}
                        >
                          {reg.source === 'admin' ? 'Input Admin' : 'Mandiri'}
                        </span>
                      </div>
                    </div>

                    <p className="text-indigo-300 text-xs font-semibold mb-3">
                      📂 {cat?.name ?? '-'} ({tour?.title ?? '-'}) •{' '}
                      {cat ? TOURNAMENT_FORMAT_LABEL[cat.format] : ''}
                    </p>

                    <div className="text-xs text-slate-300 space-y-1 mb-4 bg-slate-900/50 p-3 rounded-lg border border-slate-700/50">
                      {cat?.type === 'team' ? (
                        <>
                          <p>
                            🏢 <strong>Klub/Instansi:</strong> {reg.club_name || '-'}
                          </p>
                          <p>
                            👥 <strong>Anggota Regu ({members.length}):</strong>{' '}
                            {members.length === 0
                              ? '-'
                              : members
                                  .map((m) => athletesById.get(m.athlete_id)?.full_name ?? '-')
                                  .join(', ')}
                          </p>
                        </>
                      ) : (
                        <>
                          <p>
                            🏸 <strong>Pemain 1:</strong> {a1?.full_name ?? '-'} (
                            {a1?.club_name || reg.club_name || 'Umum'})
                          </p>
                          {cat?.type === 'double' && (
                            <p>
                              🏸 <strong>Pemain 2:</strong> {a2?.full_name ?? '-'} (
                              {a2?.club_name || 'Umum'})
                            </p>
                          )}
                        </>
                      )}

                      {(reg.status === 'rejected' || reg.status === 'returned') &&
                        reg.rejection_reason && (
                          <p
                            className={
                              reg.status === 'returned'
                                ? 'text-orange-300 pt-1'
                                : 'text-red-400 pt-1'
                            }
                          >
                            {reg.status === 'returned' ? '↩' : '❌'}{' '}
                            <strong>Catatan Verifikator:</strong> {reg.rejection_reason}
                          </p>
                        )}
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-between items-center gap-2 border-t border-slate-700 pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleTogglePayment(reg)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                          reg.payment_status === 'paid'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        💳 {PAYMENT_STATUS_LABEL[reg.payment_status ?? 'unpaid']}
                      </button>

                      <button
                        type="button"
                        onClick={() => setInspectReg(reg)}
                        className="rounded-lg bg-indigo-600/15 border border-indigo-500/30 px-2.5 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/25 transition"
                      >
                        📄 Cek Berkas
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeTab === 'queue' &&
                        ((reg.status ?? 'pending') === 'pending' || reg.status === 'returned') && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleApprove(reg.id)}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                            >
                              ✓ Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTargetId(reg.id)
                                setRejectAction('returned')
                                setRejectionReason(reg.rejection_reason ?? '')
                              }}
                              className="rounded-lg bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-300 hover:bg-orange-500/25 transition border border-orange-500/30"
                            >
                              ↩ Kembalikan
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTargetId(reg.id)
                                setRejectAction('rejected')
                                setRejectionReason(reg.rejection_reason ?? '')
                              }}
                              className="rounded-lg bg-red-600/15 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/25 transition border border-red-500/30"
                            >
                              ✕ Tolak
                            </button>
                          </>
                        )}

                      <button
                        type="button"
                        onClick={() => void handleDelete(reg.id)}
                        className="rounded-lg bg-red-600/10 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/20 transition border border-red-500/20"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-lg w-full p-6 border border-slate-700 max-h-[90vh] overflow-y-auto">
              <h2 className="text-xl font-bold mb-1">Input Peserta Langsung (Admin)</h2>
              <p className="text-xs text-slate-400 mb-4">
                Peserta yang diinput admin langsung berstatus Terverifikasi tanpa masuk antrean.
              </p>

              <form onSubmit={handleAdminDirectSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Pilih Kategori Tanding
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({CATEGORY_TYPE_LABEL[c.type]}) —{' '}
                        {tournamentsById.get(c.tournament_id)?.title ?? '-'}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedModalCategory?.type === 'team' ? (
                  <div className="border-t border-slate-700 pt-3 space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Nama Regu / Tim
                      </label>
                      <input
                        type="text"
                        value={teamName}
                        onChange={(e) => setTeamName(e.target.value)}
                        required
                        placeholder="Contoh: PB Panua Tim A"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Nama Klub / Instansi (Opsional)
                      </label>
                      <input
                        type="text"
                        value={teamClub}
                        onChange={(e) => setTeamClub(e.target.value)}
                        placeholder="Contoh: PB Panua"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-2">
                        Pilih Anggota Regu ({selectedMemberIds.length} dipilih)
                      </label>
                      <div className="max-h-36 overflow-y-auto space-y-1.5 bg-slate-900/60 p-2.5 rounded-lg border border-slate-700">
                        {athletes.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            Belum ada atlet. Tambahkan di bawah.
                          </p>
                        ) : (
                          athletes.map((a) => {
                            const checked = selectedMemberIds.includes(a.id)
                            return (
                              <label
                                key={a.id}
                                className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedMemberIds((prev) =>
                                      checked ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                                    )
                                  }
                                  className="rounded border-slate-600"
                                />
                                <span>
                                  {a.full_name} ({a.gender === 'M' ? 'Putra' : 'Putri'}
                                  {a.club_name ? ` • ${a.club_name}` : ''})
                                </span>
                              </label>
                            )
                          })
                        )}
                      </div>
                    </div>

                    <div className="bg-slate-900/60 p-3 rounded-lg border border-slate-700 space-y-2">
                      <p className="text-[11px] font-semibold text-indigo-300">
                        Tambah Atlet Cepat ke Daftar
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={quickMemberName}
                          onChange={(e) => setQuickMemberName(e.target.value)}
                          placeholder="Nama atlet"
                          className="rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                        />
                        <select
                          value={quickMemberGender}
                          onChange={(e) => setQuickMemberGender(e.target.value as Gender)}
                          className="rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="M">Putra</option>
                          <option value="F">Putri</option>
                        </select>
                        <input
                          type="date"
                          value={quickMemberBirthDate}
                          onChange={(e) => setQuickMemberBirthDate(e.target.value)}
                          className="rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={quickMemberPbsi}
                          onChange={(e) => setQuickMemberPbsi(e.target.value)}
                          placeholder="ID PBSI (jika ada)"
                          className="rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={quickMemberNik}
                          onChange={(e) => setQuickMemberNik(e.target.value)}
                          placeholder="NIK (wajib jika tanpa PBSI)"
                          className="rounded bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleQuickAddTeamAthlete()}
                        className="rounded bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600 transition"
                      >
                        + Tambah & Centang ke Regu
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {renderAthleteInputs('Data Pemain 1', p1, setP1)}
                    {selectedModalCategory?.type === 'double' &&
                      renderAthleteInputs('Data Pemain 2 (Pasangan Ganda)', p2, setP2)}
                  </>
                )}

                <label className="flex items-center gap-2 text-xs text-slate-300 pt-2">
                  <input
                    type="checkbox"
                    checked={markPaid}
                    onChange={(e) => setMarkPaid(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  Tandai status pembayaran sudah <strong>Lunas</strong>
                </label>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-700">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-600 transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Peserta Sah'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Pesan / Catatan Verifikator (Kembalikan atau Tolak Pendaftaran Peserta) */}
        {rejectTargetId && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-md w-full p-6 border border-slate-700 space-y-4">
              <div>
                <h2 className="text-lg font-bold">
                  {rejectAction === 'returned'
                    ? 'Kembalikan Pendaftaran untuk Revisi'
                    : 'Tolak Pendaftaran Peserta'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {rejectAction === 'returned'
                    ? 'PB akan melihat catatan ini, memperbaiki berkas/data atlet, lalu mengirim ulang untuk verifikasi.'
                    : 'Tuliskan alasan penolakan yang jelas agar PB memahami keputusan verifikator.'}
                </p>
              </div>
              <form onSubmit={handleRejectSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Pesan / Catatan Verifikator *
                  </label>
                  <textarea
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    required
                    rows={3}
                    placeholder={
                      rejectAction === 'returned'
                        ? 'Contoh: Foto KTP Pemain 2 kurang jelas, mohon unggah ulang foto KTP dan dokumen domisili.'
                        : 'Contoh: Usia pemain melewati batas kategori / tidak memenuhi syarat domisili.'
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setRejectTargetId(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-600 transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-50 ${
                      rejectAction === 'returned'
                        ? 'bg-orange-600 hover:bg-orange-500'
                        : 'bg-red-600 hover:bg-red-500'
                    }`}
                  >
                    {submitting
                      ? 'Menyimpan...'
                      : rejectAction === 'returned'
                        ? '↩ Kembalikan ke PB'
                        : '✕ Tolak Pendaftaran'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Tolak Akun PB */}
        {pbRejectTarget && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-md w-full p-6 border border-slate-700 space-y-4">
              <div>
                <h2 className="text-lg font-bold">Tolak Akun PB</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {pbRejectTarget.club_name || pbRejectTarget.full_name}
                </p>
              </div>
              <form onSubmit={handleRejectPbSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Pesan / Catatan Verifikator *
                  </label>
                  <textarea
                    value={pbRejectNote}
                    onChange={(e) => setPbRejectNote(e.target.value)}
                    required
                    rows={3}
                    placeholder="Contoh: Nomor WhatsApp tidak dapat dihubungi / data PB belum valid."
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPbRejectTarget(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Tolak Akun PB'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Cek Berkas & Identitas Atlet Verifikator */}
        {inspectReg && (
          <div
            onClick={() => setInspectReg(null)}
            className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 rounded-2xl max-w-2xl w-full p-6 border border-slate-700 max-h-[90vh] overflow-y-auto space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Periksa Data & Berkas Atlet</h2>
                  <p className="text-xs text-indigo-300 mt-0.5">
                    {categoriesById.get(inspectReg.category_id)?.name ?? '-'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectReg(null)}
                  className="rounded-lg bg-slate-700 px-3 py-1 text-xs font-semibold text-white"
                >
                  Tutup ✕
                </button>
              </div>

              {(() => {
                const cat = categoriesById.get(inspectReg.category_id)
                const list: Tables<'athletes'>[] = []
                if (cat?.type === 'team') {
                  const tms = teamMembersByRegId.get(inspectReg.id) ?? []
                  for (const tm of tms) {
                    const a = athletesById.get(tm.athlete_id)
                    if (a) list.push(a)
                  }
                } else {
                  const a1 = inspectReg.athlete_1_id
                    ? athletesById.get(inspectReg.athlete_1_id)
                    : undefined
                  const a2 = inspectReg.athlete_2_id
                    ? athletesById.get(inspectReg.athlete_2_id)
                    : undefined
                  if (a1) list.push(a1)
                  if (a2) list.push(a2)
                }

                if (list.length === 0) {
                  return (
                    <p className="text-xs text-slate-400">
                      Tidak ada profil atlet tertaut pada pendaftaran ini.
                    </p>
                  )
                }

                return (
                  <div className="space-y-4">
                    {list.map((ath, idx) => (
                      <div
                        key={ath.id}
                        className="rounded-xl bg-slate-900/60 border border-slate-700 p-4 space-y-3"
                      >
                        <div className="flex items-center gap-3">
                          {ath.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={ath.photo_url}
                              alt={ath.full_name}
                              className="w-14 h-14 rounded-full object-cover border-2 border-indigo-500/40 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-full bg-slate-700 flex items-center justify-center text-base font-bold text-white shrink-0">
                              {ath.full_name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="text-sm font-bold text-white">
                              Pemain {idx + 1}: {ath.full_name}
                              {ath.nickname ? ` (${ath.nickname})` : ''}
                            </p>
                            <p className="text-xs text-slate-400">
                              PB: {ath.club_name || '-'} •{' '}
                              {ath.gender === 'M' ? 'Putra (M)' : 'Putri (F)'}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-300">
                          <p>
                            <strong>ID PBSI:</strong> {ath.pbsi_id || '-'}
                          </p>
                          <p>
                            <strong>NIK:</strong> {ath.nik || '-'}
                          </p>
                          <p>
                            <strong>TTL:</strong> {ath.birth_place || '-'}, {ath.birth_date}
                          </p>
                          <p>
                            <strong>Alamat KTP:</strong> {ath.ktp_address || '-'}
                          </p>
                          {ath.domicile_address && (
                            <p className="sm:col-span-2">
                              <strong>Alamat Domisili:</strong> {ath.domicile_address}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-700/70">
                          {ath.photo_url && (
                            <a
                              href={ath.photo_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg bg-indigo-600/20 border border-indigo-500/30 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                            >
                              🧑 Foto Wajah
                            </a>
                          )}
                          {ath.ktp_photo_url ? (
                            <a
                              href={ath.ktp_photo_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:underline"
                            >
                              🪪 Foto KTP
                            </a>
                          ) : (
                            <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-500">
                              Foto KTP belum diunggah
                            </span>
                          )}
                          {ath.domicile_doc_url && (
                            <a
                              href={ath.domicile_doc_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg bg-sky-600/20 border border-sky-500/30 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:underline"
                            >
                              📄 Dokumen Domisili
                            </a>
                          )}
                          {ath.sk_doc_url && (
                            <a
                              href={ath.sk_doc_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg bg-amber-600/20 border border-amber-500/30 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:underline"
                            >
                              📜 Dokumen SK
                            </a>
                          )}
                          {ath.other_doc_url && (
                            <a
                              href={ath.other_doc_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg bg-purple-600/20 border border-purple-500/30 px-2.5 py-1 text-[11px] font-semibold text-purple-300 hover:underline"
                            >
                              📎 {ath.other_doc_label || 'Dokumen Lain'}
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              })()}
            </div>
          </div>
        )}
        {isSuperAdmin && showImportModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-lg w-full p-6 border border-slate-700 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h2 className="text-lg font-bold">Import Data Atlet (Excel)</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Unggah file .xlsx / .xls / .csv berisi daftar atlet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-600"
                >
                  ⬇ Template Excel
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Tujuan Import
                </label>
                <select
                  value={importTargetCatId}
                  onChange={(e) => {
                    setImportTargetCatId(e.target.value)
                    setImportItems([])
                    setImportErrors([])
                  }}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  <option value="master_only">Hanya Import ke Master Atlet</option>
                  {categories
                    .filter((c) => c.type !== 'team')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Daftarkan ke: {c.name} ({CATEGORY_TYPE_LABEL[c.type]})
                      </option>
                    ))}
                </select>
              </div>

              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void handleExcelFile(f)
                }}
                className="w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 py-2 file:text-xs file:font-semibold file:text-white"
              />

              {importErrors.length > 0 && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-xs text-red-400 space-y-1 max-h-32 overflow-y-auto">
                  {importErrors.map((err, i) => (
                    <p key={i}>• {err}</p>
                  ))}
                </div>
              )}

              {importItems.length > 0 && (
                <p className="text-xs text-emerald-400 font-semibold">
                  ✓ {importItems.length} baris siap di-import.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={importing || importItems.length === 0}
                  onClick={() => void handleExecuteImport()}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {importing ? 'Mengimport...' : `Import ${importItems.length} Baris`}
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      </div>
    </div>
  )
}
