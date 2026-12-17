'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import type { Gender, RegistrationStatus, Tables } from '@/utils/database.types'
import {
  CATEGORY_TYPE_LABEL,
  PAYMENT_STATUS_LABEL,
  REGISTRATION_STATUS_LABEL,
  TOURNAMENT_FORMAT_LABEL,
  registrationDisplayName,
} from '@/utils/tournamentHelpers'
import { prepareDocumentUpload, resizeAndCropSquareImage } from '@/utils/imageUpload'
import BracketAndScheduleView from '@/components/BracketAndScheduleView'
import ConfirmModal, { type ConfirmDialogState } from '@/components/ConfirmModal'

type PortalTab = 'open' | 'my_regs' | 'athletes' | 'schedule'

const REG_STATUS_STYLE: Record<RegistrationStatus, string> = {
  pending: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  verified: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  returned: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  rejected: 'bg-red-500/10 text-red-300 border-red-500/30',
}

async function fetchPortalBundle(supabase: ReturnType<typeof createClient>, userId: string) {
  const [
    tourRes,
    catRes,
    athRes,
    myRegRes,
    tmRes,
    allRegRes,
    grpRes,
    gmRes,
    matchRes,
    profRes,
    settingsRes,
    ownedClubsRes,
    managedClubsRes,
  ] = await Promise.all([
    supabase
      .from('tournaments')
      .select('*')
      .in('status', ['registration', 'ongoing', 'completed'])
      .order('start_date', { ascending: true }),
    supabase.from('categories').select('*').order('name', { ascending: true }),
    supabase.from('athletes').select('*').order('full_name', { ascending: true }),
    supabase
      .from('registrations')
      .select('*')
      .eq('submitted_by', userId)
      .order('created_at', { ascending: false }),
    supabase.from('team_members').select('*'),
    supabase.from('registrations').select('*').eq('status', 'verified'),
    supabase.from('groups').select('*').order('group_order', { ascending: true }),
    supabase.from('group_members').select('*'),
    supabase
      .from('matches')
      .select('*')
      .order('round_number', { ascending: true })
      .order('match_number', { ascending: true }),
    supabase
      .from('profiles')
      .select(
        'full_name, phone, club_id, club_name, club_pbsi_id, club_logo_url, account_status, account_verification_note, club_scope, origin_region'
      )
      .eq('id', userId)
      .maybeSingle(),
    supabase.from('app_settings').select('app_title, admin_whatsapp').eq('id', 1).maybeSingle(),
    supabase.from('clubs').select('id, name, club_scope, origin_region').eq('admin_user_id', userId),
    supabase
      .from('club_managers')
      .select('club_id, clubs(id, name, club_scope, origin_region)')
      .eq('user_id', userId),
  ])

  return {
    tourRes,
    catRes,
    athRes,
    myRegRes,
    tmRes,
    allRegRes,
    grpRes,
    gmRes,
    matchRes,
    profRes,
    settingsRes,
    ownedClubsRes,
    managedClubsRes,
  }
}

export default function SelfRegistrationPortal({
  role,
  userId,
  email,
}: {
  role: 'club_admin' | 'athlete'
  userId: string
  email: string
}) {
  const [tournaments, setTournaments] = useState<Tables<'tournaments'>[]>([])
  const [categories, setCategories] = useState<Tables<'categories'>[]>([])
  const [allAthletes, setAllAthletes] = useState<Tables<'athletes'>[]>([])
  const [myRegistrations, setMyRegistrations] = useState<Tables<'registrations'>[]>([])
  const [teamMembers, setTeamMembers] = useState<Tables<'team_members'>[]>([])
  const [verifiedRegs, setVerifiedRegs] = useState<Tables<'registrations'>[]>([])
  const [groups, setGroups] = useState<Tables<'groups'>[]>([])
  const [groupMembers, setGroupMembers] = useState<Tables<'group_members'>[]>([])
  const [matches, setMatches] = useState<Tables<'matches'>[]>([])
  const [scheduleCatId, setScheduleCatId] = useState('')
  const [managedClubIds, setManagedClubIds] = useState<string[]>([])
  const [primaryManagedClubId, setPrimaryManagedClubId] = useState<string | null>(null)

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const supabase = createClient()

  const tabParam = searchParams.get('tab')
  const activeTab: PortalTab =
    tabParam === 'my_regs' || tabParam === 'athletes' || tabParam === 'schedule'
      ? tabParam
      : 'open'

  const setActiveTab = (next: PortalTab) => {
    router.replace(`${pathname}?tab=${next}`)
  }
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Profil PB & Status Verifikasi Akun
  const [profileClubName, setProfileClubName] = useState('')
  const [profileClubScope, setProfileClubScope] = useState<
    'pohuwato_member' | 'pohuwato_non_member' | 'external_guest'
  >('pohuwato_member')
  const [profileOriginRegion, setProfileOriginRegion] = useState('')
  const [profileClubPbsiId, setProfileClubPbsiId] = useState('')
  const [profileClubLogo, setProfileClubLogo] = useState('')
  const [profileOfficialName, setProfileOfficialName] = useState('')
  const [profilePhone, setProfilePhone] = useState('')
  const [accountStatus, setAccountStatus] = useState<'pending' | 'approved' | 'rejected'>(
    'approved'
  )
  const [accountNote, setAccountNote] = useState('')
  const [adminWhatsapp, setAdminWhatsapp] = useState('')
  const [appTitle, setAppTitle] = useState('BADMINTON PLANNER - PBSI POHUWATO')

  // Form Atlet & 5 Dokumen Persyaratan
  const [showAthleteModal, setShowAthleteModal] = useState(false)
  const [editingAthleteId, setEditingAthleteId] = useState<string | null>(null)
  const [athName, setAthName] = useState('')
  const [athNickname, setAthNickname] = useState('')
  const [athGender, setAthGender] = useState<Gender>('M')
  const [athBirthPlace, setAthBirthPlace] = useState('')
  const [athBirthDate, setAthBirthDate] = useState('2005-01-01')
  const [athClub, setAthClub] = useState('')
  const [athPbsi, setAthPbsi] = useState('')
  const [athNik, setAthNik] = useState('')
  const [athKtpAddress, setAthKtpAddress] = useState('')
  const [athDomicileAddress, setAthDomicileAddress] = useState('')
  const [athPhotoUrl, setAthPhotoUrl] = useState('')
  const [athKtpPhotoUrl, setAthKtpPhotoUrl] = useState('')
  const [athDomicileDocUrl, setAthDomicileDocUrl] = useState('')
  const [athSkDocUrl, setAthSkDocUrl] = useState('')
  const [athOtherDocUrl, setAthOtherDocUrl] = useState('')
  const [athOtherDocLabel, setAthOtherDocLabel] = useState('')
  const [uploadingField, setUploadingField] = useState<string | null>(null)
  const [athleteViewMode, setAthleteViewMode] = useState<'grid' | 'list'>('grid')
  const [athleteSearch, setAthleteSearch] = useState('')
  const [athleteGenderFilter, setAthleteGenderFilter] = useState<'all' | Gender>('all')
  const [detailAthlete, setDetailAthlete] = useState<Tables<'athletes'> | null>(null)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null)

  // Modal Daftar Kategori
  const [registerCategory, setRegisterCategory] = useState<Tables<'categories'> | null>(null)
  const [regAthlete1Id, setRegAthlete1Id] = useState('')
  const [regAthlete2Id, setRegAthlete2Id] = useState('')
  const [regTeamName, setRegTeamName] = useState('')
  const [regTeamClub, setRegTeamClub] = useState('')
  const [regTeamMemberIds, setRegTeamMemberIds] = useState<string[]>([])

  const applyBundle = useCallback(
    (res: Awaited<ReturnType<typeof fetchPortalBundle>>) => {
      const errors: string[] = []
      if (res.tourRes.error) errors.push(res.tourRes.error.message)
      if (res.catRes.error) errors.push(res.catRes.error.message)
      if (res.athRes.error) errors.push(res.athRes.error.message)
      if (res.myRegRes.error) errors.push(res.myRegRes.error.message)
      if (res.tmRes.error) errors.push(res.tmRes.error.message)

      if (errors.length > 0) {
        setErrorMsg(`Gagal memuat data: ${errors.join(' | ')}`)
      }

      const cats = res.catRes.data ?? []
      setTournaments(res.tourRes.data ?? [])
      setCategories(cats)
      setAllAthletes(res.athRes.data ?? [])
      setMyRegistrations(res.myRegRes.data ?? [])
      setTeamMembers(res.tmRes.data ?? [])
      setVerifiedRegs(res.allRegRes.data ?? [])
      setGroups(res.grpRes.data ?? [])
      setGroupMembers(res.gmRes.data ?? [])
      setMatches(res.matchRes.data ?? [])
      const ownedClubs = res.ownedClubsRes.data ?? []
      const managedClubRows = (res.managedClubsRes.data ?? [])
        .map((m) => (Array.isArray(m.clubs) ? m.clubs[0] : m.clubs))
        .filter((c): c is { id: string; name: string; club_scope: string; origin_region: string } =>
          Boolean(c)
        )
      const allManaged = [...ownedClubs, ...managedClubRows]
      const uniqueClubIds = Array.from(
        new Set([
          ...allManaged.map((c) => c.id),
          ...(res.profRes.data?.club_id ? [res.profRes.data.club_id] : []),
        ])
      )
      const firstClub = allManaged[0]
      setManagedClubIds(uniqueClubIds)
      setPrimaryManagedClubId(firstClub?.id ?? res.profRes.data?.club_id ?? null)
      setProfileClubName(firstClub?.name ?? res.profRes.data?.club_name ?? '')
      const effectiveScope = firstClub?.club_scope ?? res.profRes.data?.club_scope
      setProfileClubScope(
        effectiveScope === 'external_guest'
          ? 'external_guest'
          : effectiveScope === 'pohuwato_non_member'
            ? 'pohuwato_non_member'
            : 'pohuwato_member'
      )
      setProfileOriginRegion(firstClub?.origin_region ?? res.profRes.data?.origin_region ?? '')
      setProfileClubPbsiId(res.profRes.data?.club_pbsi_id ?? '')
      setProfileClubLogo(res.profRes.data?.club_logo_url ?? '')
      setProfileOfficialName(res.profRes.data?.full_name ?? '')
      setProfilePhone(res.profRes.data?.phone ?? '')
      const rawStatus = res.profRes.data?.account_status
      setAccountStatus(
        rawStatus === 'pending' || rawStatus === 'rejected' ? rawStatus : 'approved'
      )
      setAccountNote(res.profRes.data?.account_verification_note ?? '')
      if (res.settingsRes.data) {
        setAppTitle(res.settingsRes.data.app_title)
        setAdminWhatsapp(res.settingsRes.data.admin_whatsapp ?? '')
      }
      setScheduleCatId((prev) => prev || (cats[0]?.id ?? ''))
      setLoading(false)
    },
    []
  )

  useEffect(() => {
    let active = true
    void fetchPortalBundle(supabase, userId).then((res) => {
      if (active) applyBundle(res)
    })
    return () => {
      active = false
    }
  }, [supabase, userId, applyBundle])

  const refresh = () => {
    void fetchPortalBundle(supabase, userId).then(applyBundle)
  }

  const athletesById = useMemo(
    () => new Map(allAthletes.map((a) => [a.id, a])),
    [allAthletes]
  )
  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  )
  const myAthletes = useMemo(() => {
    if (role === 'club_admin') {
      const clubIdSet = new Set(managedClubIds)
      return allAthletes.filter(
        (a) => a.club_admin_id === userId || (a.club_id !== null && clubIdSet.has(a.club_id))
      )
    }
    return allAthletes.filter((a) => a.user_id === userId)
  }, [allAthletes, role, userId, managedClubIds])
  const selfAthleteProfile = role === 'athlete' ? myAthletes[0] : undefined
  const openTournaments = useMemo(
    () => tournaments.filter((t) => t.status === 'registration'),
    [tournaments]
  )
  const verifiedRegsById = useMemo(
    () => new Map(verifiedRegs.map((r) => [r.id, r])),
    [verifiedRegs]
  )
  const scheduleCategory = categoriesById.get(scheduleCatId)
  const isAccountApproved = accountStatus === 'approved'

  const buildWaPanitiaHref = () => {
    const lines = [
      `Halo Panitia ${appTitle},`,
      `Mohon bantuan verifikasi akun PB kami:`,
      `• Nama PB: ${profileClubName || '-'}`,
      `• ID PBSI PB: ${profileClubPbsiId || '-'}`,
      `• Official / PJ: ${profileOfficialName || '-'}`,
      `• Email: ${email}`,
      `• No. WA: ${profilePhone || '-'}`,
    ]
    const text = encodeURIComponent(lines.join('\n'))
    const digits = adminWhatsapp.replace(/[^\d+]/g, '').replace(/^\+/, '')
    const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits
    return normalized ? `https://wa.me/${normalized}?text=${text}` : `https://wa.me/?text=${text}`
  }

  const openAthleteForm = (existing?: Tables<'athletes'>) => {
    setErrorMsg('')
    setSuccessMsg('')
    if (existing) {
      setEditingAthleteId(existing.id)
      setAthName(existing.full_name)
      setAthNickname(existing.nickname ?? '')
      setAthGender(existing.gender)
      setAthBirthPlace(existing.birth_place ?? '')
      setAthBirthDate(existing.birth_date)
      setAthClub(role === 'club_admin' ? profileClubName || (existing.club_name ?? '') : (existing.club_name ?? ''))
      setAthPbsi(existing.pbsi_id ?? '')
      setAthNik(existing.nik ?? '')
      setAthKtpAddress(existing.ktp_address ?? '')
      setAthDomicileAddress(existing.domicile_address ?? '')
      setAthPhotoUrl(existing.photo_url ?? '')
      setAthKtpPhotoUrl(existing.ktp_photo_url ?? '')
      setAthDomicileDocUrl(existing.domicile_doc_url ?? '')
      setAthSkDocUrl(existing.sk_doc_url ?? '')
      setAthOtherDocUrl(existing.other_doc_url ?? '')
      setAthOtherDocLabel(existing.other_doc_label ?? '')
    } else {
      setEditingAthleteId(null)
      setAthName('')
      setAthNickname('')
      setAthGender('M')
      setAthBirthPlace('')
      setAthBirthDate('2005-01-01')
      setAthClub(role === 'club_admin' ? profileClubName : '')
      setAthPbsi('')
      setAthNik('')
      setAthKtpAddress('')
      setAthDomicileAddress('')
      setAthPhotoUrl('')
      setAthKtpPhotoUrl('')
      setAthDomicileDocUrl('')
      setAthSkDocUrl('')
      setAthOtherDocUrl('')
      setAthOtherDocLabel('')
    }
    setShowAthleteModal(true)
  }

  const handlePhotoUpload = async (file: File) => {
    setUploadingField('photo')
    setErrorMsg('')

    try {
      const processed = await resizeAndCropSquareImage(file, 512, 0.85)
      const path = `${userId}/face-${crypto.randomUUID()}.webp`
      const { error: uploadErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, processed, { upsert: true, contentType: 'image/webp' })

      if (uploadErr) {
        throw new Error(`Gagal mengunggah foto: ${uploadErr.message}`)
      }

      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      setAthPhotoUrl(data.publicUrl)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto.')
    } finally {
      setUploadingField(null)
    }
  }

  const handleDocumentUpload = async (
    file: File,
    field: 'ktp' | 'domicile' | 'sk' | 'other'
  ) => {
    setUploadingField(field)
    setErrorMsg('')

    try {
      const { file: processed, ext, contentType } = await prepareDocumentUpload(file)
      const path = `${userId}/doc-${field}-${crypto.randomUUID()}.${ext}`
      const { error: uploadErr } = await supabase.storage
        .from('athlete-photos')
        .upload(path, processed, { upsert: true, contentType })

      if (uploadErr) {
        throw new Error(`Gagal mengunggah berkas: ${uploadErr.message}`)
      }

      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path)
      if (field === 'ktp') setAthKtpPhotoUrl(data.publicUrl)
      else if (field === 'domicile') setAthDomicileDocUrl(data.publicUrl)
      else if (field === 'sk') setAthSkDocUrl(data.publicUrl)
      else setAthOtherDocUrl(data.publicUrl)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses berkas.')
    } finally {
      setUploadingField(null)
    }
  }

  const handleSaveAthlete = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!athPbsi.trim() && !athNik.trim()) {
      setErrorMsg('Wajib mengisi minimal salah satu: ID PBSI atau NIK.')
      return
    }

    setSubmitting(true)
    setErrorMsg('')
    setSuccessMsg('')

    const resolvedClub =
      role === 'club_admin' && profileClubName ? profileClubName : athClub.trim() || null

    const basePayload = {
      full_name: athName.trim(),
      nickname: athNickname.trim() || null,
      gender: athGender,
      birth_place: athBirthPlace.trim() || null,
      birth_date: athBirthDate,
      club_name: resolvedClub,
      pbsi_id: athPbsi.trim() || null,
      nik: athNik.trim() || null,
      ktp_address: athKtpAddress.trim() || null,
      domicile_address: athDomicileAddress.trim() || null,
      photo_url: athPhotoUrl.trim() || null,
      ktp_photo_url: athKtpPhotoUrl.trim() || null,
      domicile_doc_url: athDomicileDocUrl.trim() || null,
      sk_doc_url: athSkDocUrl.trim() || null,
      other_doc_url: athOtherDocUrl.trim() || null,
      other_doc_label: athOtherDocLabel.trim() || null,
    }

    const { error } = editingAthleteId
      ? await supabase.from('athletes').update(basePayload).eq('id', editingAthleteId)
      : await supabase.from('athletes').insert({
          ...basePayload,
          club_id: role === 'club_admin' ? primaryManagedClubId : null,
          club_admin_id: role === 'club_admin' ? userId : null,
          user_id: role === 'athlete' ? userId : null,
          created_by: userId,
        })

    setSubmitting(false)

    if (error) {
      if (error.code === '23505') {
        setErrorMsg('ID PBSI atau NIK tersebut sudah terdaftar pada PB/atlet lain!')
      } else {
        setErrorMsg(`Gagal menyimpan data atlet: ${error.message}`)
      }
      return
    }

    setShowAthleteModal(false)
    setSuccessMsg('Data atlet berhasil disimpan.')
    refresh()
  }

  const handleDeleteAthlete = (id: string) => {
    setConfirmDialog({
      title: 'Hapus Data Atlet?',
      message: 'Pendaftaran turnamen yang menggunakan atlet ini juga akan ikut terhapus.',
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('athletes').delete().eq('id', id)
        if (error) {
          setErrorMsg(`Gagal menghapus atlet: ${error.message}`)
        } else {
          refresh()
        }
      },
    })
  }

  const openRegisterModal = (category: Tables<'categories'>) => {
    setErrorMsg('')
    setSuccessMsg('')
    if (myAthletes.length === 0) {
      setErrorMsg(
        role === 'club_admin'
          ? 'Tambahkan minimal 1 atlet klub di tab "Atlet Klub Saya" sebelum mendaftar turnamen.'
          : 'Lengkapi "Profil Atlet Saya" terlebih dahulu sebelum mendaftar turnamen.'
      )
      setActiveTab('athletes')
      return
    }

    setRegisterCategory(category)
    const defaultA1 = myAthletes[0]?.id ?? ''
    setRegAthlete1Id(defaultA1)
    const partnerPool = allAthletes.filter((a) => a.id !== defaultA1)
    setRegAthlete2Id(partnerPool[0]?.id ?? '')
    setRegTeamName('')
    setRegTeamClub(myAthletes[0]?.club_name ?? '')
    setRegTeamMemberIds([])
  }

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!registerCategory) return

    setSubmitting(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      if (registerCategory.type === 'team') {
        if (!regTeamName.trim()) {
          throw new Error('Nama regu wajib diisi.')
        }
        if (regTeamMemberIds.length === 0) {
          throw new Error('Pilih minimal 1 atlet anggota regu.')
        }

        const { data: regData, error: regError } = await supabase
          .from('registrations')
          .insert({
            category_id: registerCategory.id,
            team_name: regTeamName.trim(),
            club_name: regTeamClub.trim() || null,
            source: 'self',
            status: 'pending',
            payment_status: 'unpaid',
            submitted_by: userId,
          })
          .select('id')
          .single()

        if (regError || !regData) {
          throw new Error(regError?.message ?? 'Gagal mengirim pendaftaran regu.')
        }

        const { error: tmError } = await supabase.from('team_members').insert(
          regTeamMemberIds.map((athleteId) => ({
            registration_id: regData.id,
            athlete_id: athleteId,
          }))
        )

        if (tmError) {
          throw new Error(`Regu terdaftar tetapi gagal menyimpan anggota: ${tmError.message}`)
        }
      } else {
        if (!regAthlete1Id) {
          throw new Error('Pilih Pemain 1 terlebih dahulu.')
        }
        if (registerCategory.type === 'double') {
          if (!regAthlete2Id) {
            throw new Error('Pilih Pemain 2 untuk pasangan ganda.')
          }
          if (regAthlete1Id === regAthlete2Id) {
            throw new Error('Pemain 1 dan Pemain 2 harus berbeda.')
          }
        }

        const a1 = athletesById.get(regAthlete1Id)
        const { error } = await supabase.from('registrations').insert({
          category_id: registerCategory.id,
          athlete_1_id: regAthlete1Id,
          athlete_2_id: registerCategory.type === 'double' ? regAthlete2Id : null,
          club_name: a1?.club_name ?? null,
          source: 'self',
          status: 'pending',
          payment_status: 'unpaid',
          submitted_by: userId,
        })

        if (error) {
          throw new Error(error.message)
        }
      }

      setRegisterCategory(null)
      setSuccessMsg(
        'Pendaftaran berhasil dikirim dan sedang menunggu verifikasi dari admin turnamen.'
      )
      setActiveTab('my_regs')
      refresh()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mendaftarkan peserta.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleResubmitReturned = async (regId: string) => {
    setErrorMsg('')
    setSuccessMsg('')
    const { error } = await supabase
      .from('registrations')
      .update({ status: 'pending' })
      .eq('id', regId)

    if (error) {
      setErrorMsg(`Gagal mengirim ulang pendaftaran: ${error.message}`)
      return
    }
    setSuccessMsg('Pendaftaran dikirim ulang ke antrean verifikasi panitia!')
    refresh()
  }

  const handleCancelPending = (regId: string) => {
    setConfirmDialog({
      title: 'Batalkan Pendaftaran?',
      message: 'Pendaftaran yang sedang menunggu verifikasi ini akan dibatalkan.',
      confirmLabel: 'Ya, Batalkan',
      variant: 'warning',
      onConfirm: async () => {
        const { error } = await supabase.from('registrations').delete().eq('id', regId)
        if (error) {
          setErrorMsg(`Gagal membatalkan: ${error.message}`)
        } else {
          setSuccessMsg('Pendaftaran dibatalkan.')
          refresh()
        }
      },
    })
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6 bg-slate-800 p-6 rounded-xl border border-slate-700 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {role === 'club_admin' && profileClubLogo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profileClubLogo}
                alt={profileClubName || 'Logo PB'}
                className="w-14 h-14 rounded-xl object-cover bg-white border border-slate-600 shrink-0"
              />
            )}
            <div>
              <h1 className="text-xl sm:text-2xl font-bold">
                {role === 'club_admin'
                  ? profileClubName || 'Dashboard Admin PB'
                  : 'Dashboard Atlet'}
              </h1>
              <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
                {role === 'club_admin' && profileOfficialName
                  ? `Official: ${profileOfficialName} • `
                  : ''}
                {email}
                {profileClubPbsiId ? ` • ID PBSI: ${profileClubPbsiId}` : ''}
              </p>
            </div>
          </div>

          {role === 'club_admin' && (
            <span
              className={`text-xs px-3 py-1 rounded-full font-semibold border ${
                accountStatus === 'approved'
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : accountStatus === 'rejected'
                    ? 'bg-red-500/15 text-red-400 border-red-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {accountStatus === 'approved'
                ? '✓ Akun PB Terverifikasi'
                : accountStatus === 'rejected'
                  ? '✕ Akun PB Ditolak'
                  : '⏳ Menunggu Verifikasi Akun PB'}
            </span>
          )}
        </div>

        {/* Banner Status Verifikasi Akun PB (jika belum disetujui) */}
        {role === 'club_admin' && accountStatus !== 'approved' && (
          <div
            className={`mb-6 rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
              accountStatus === 'rejected'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}
          >
            <div className="space-y-1 text-xs sm:text-sm">
              <p className="font-bold">
                {accountStatus === 'rejected'
                  ? 'Pendaftaran Akun PB Anda Ditolak / Perlu Perbaikan'
                  : 'Akun PB Anda Sedang Menunggu Verifikasi & Validasi Panitia'}
              </p>
              <p className="text-xs opacity-90">
                {accountStatus === 'rejected'
                  ? accountNote || 'Silakan hubungi panitia untuk informasi lebih lanjut.'
                  : 'Anda sudah dapat mulai melengkapi data atlet di tab "Atlet Klub", namun pendaftaran ke turnamen baru aktif setelah akun PB disetujui oleh Admin Turnamen / Super Admin.'}
              </p>
            </div>
            <a
              href={buildWaPanitiaHref()}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition text-center"
            >
              📲 Konfirmasi WA Panitia
            </a>
          </div>
        )}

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

        <div className="flex overflow-x-auto gap-2 mb-6 pb-1">
          <button
            type="button"
            onClick={() => setActiveTab('open')}
            className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs md:text-sm font-semibold transition ${
              activeTab === 'open'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            Turnamen Dibuka ({openTournaments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my_regs')}
            className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs md:text-sm font-semibold transition ${
              activeTab === 'my_regs'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            Status Pendaftaran ({myRegistrations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs md:text-sm font-semibold transition ${
              activeTab === 'schedule'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            Jadwal & Bagan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('athletes')}
            className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs md:text-sm font-semibold transition ${
              activeTab === 'athletes'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            {role === 'club_admin' ? `Atlet Klub (${myAthletes.length})` : 'Profil Atlet'}
          </button>
        </div>

        {loading ? (
          <p className="text-center text-slate-400 py-10">Memuat data...</p>
        ) : activeTab === 'open' ? (
          openTournaments.length === 0 ? (
            <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
              Saat ini belum ada turnamen yang membuka pendaftaran.
            </div>
          ) : (
            <div className="space-y-6">
              {openTournaments.map((tour) => {
                const tourCats = categories.filter((c) => c.tournament_id === tour.id)
                return (
                  <div
                    key={tour.id}
                    className="bg-slate-800 p-6 rounded-xl border border-slate-700"
                  >
                    <div className="flex flex-wrap justify-between items-start gap-2 mb-4">
                      <div>
                        <h2 className="text-xl font-bold text-white">{tour.title}</h2>
                        <p className="text-xs text-slate-400 mt-1">
                          📅 {tour.start_date} s/d {tour.end_date} • 📍{' '}
                          {tour.location || 'Lokasi menyusul'}
                        </p>
                      </div>
                      <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 font-medium">
                        Pendaftaran Dibuka
                      </span>
                    </div>

                    {tourCats.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Belum ada kategori yang dibuka pada turnamen ini.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {tourCats.map((cat) => {
                          const teamBlockedForAthlete =
                            role === 'athlete' && cat.type === 'team'
                          const localOnlyBlockedForGuest =
                            role === 'club_admin' &&
                            profileClubScope === 'external_guest' &&
                            (cat.eligibility_scope === 'pohuwato_only' ||
                              cat.eligibility_scope === 'pohuwato_members_only')
                          const memberOnlyBlockedForNonMember =
                            role === 'club_admin' &&
                            profileClubScope === 'pohuwato_non_member' &&
                            cat.eligibility_scope === 'pohuwato_members_only'
                          const scopeBlocked =
                            localOnlyBlockedForGuest || memberOnlyBlockedForNonMember
                          return (
                            <div
                              key={cat.id}
                              className="bg-slate-900/60 p-4 rounded-lg border border-slate-700 flex justify-between items-center gap-3"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h3 className="text-sm font-bold text-white">{cat.name}</h3>
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                                      cat.eligibility_scope === 'pohuwato_members_only'
                                        ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                                        : cat.eligibility_scope === 'pohuwato_only'
                                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                          : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                                    }`}
                                  >
                                    {cat.eligibility_scope === 'pohuwato_members_only'
                                      ? '🏛️ Khusus Anggota PBSI'
                                      : cat.eligibility_scope === 'pohuwato_only'
                                        ? '📍 Lokal Pohuwato'
                                        : '🌐 Open'}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-400 mt-1">
                                  {CATEGORY_TYPE_LABEL[cat.type]} •{' '}
                                  {TOURNAMENT_FORMAT_LABEL[cat.format]} •{' '}
                                  {cat.registration_fee != null
                                    ? `Rp ${Number(cat.registration_fee).toLocaleString('id-ID')}`
                                    : 'Gratis'}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={
                                  teamBlockedForAthlete ||
                                  scopeBlocked ||
                                  !isAccountApproved
                                }
                                onClick={() => openRegisterModal(cat)}
                                title={
                                  !isAccountApproved
                                    ? 'Akun PB harus diverifikasi panitia terlebih dahulu'
                                    : memberOnlyBlockedForNonMember
                                      ? 'Kategori ini khusus PB Anggota Resmi yang telah disahkan Pengkab PBSI Pohuwato'
                                      : localOnlyBlockedForGuest
                                        ? `Kategori ini khusus PB domisili Pohuwato (akun Anda: PB Tamu ${profileOriginRegion || 'Luar Daerah'})`
                                        : teamBlockedForAthlete
                                          ? 'Kategori beregu didaftarkan melalui Admin Klub'
                                          : undefined
                                }
                                className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-40"
                              >
                                {!isAccountApproved
                                  ? 'Menunggu Verifikasi PB'
                                  : memberOnlyBlockedForNonMember
                                    ? 'Khusus Anggota PBSI'
                                    : localOnlyBlockedForGuest
                                      ? 'Khusus Lokal'
                                      : teamBlockedForAthlete
                                        ? 'Khusus Klub'
                                        : 'Daftar'}
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )
        ) : activeTab === 'my_regs' ? (
          myRegistrations.length === 0 ? (
            <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
              Anda belum mengirim pendaftaran turnamen.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {myRegistrations.map((reg) => {
                const cat = categoriesById.get(reg.category_id)
                const status = reg.status ?? 'pending'
                const members = teamMembers.filter((m) => m.registration_id === reg.id)

                return (
                  <div
                    key={reg.id}
                    className="bg-slate-800 p-6 rounded-xl border border-slate-700 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <h3 className="text-lg font-bold text-white">
                          {registrationDisplayName(reg, cat?.type, athletesById)}
                        </h3>
                        <span
                          className={`shrink-0 text-xs px-2.5 py-0.5 rounded-full border font-medium ${REG_STATUS_STYLE[status]}`}
                        >
                          {REGISTRATION_STATUS_LABEL[status]}
                        </span>
                      </div>
                      <p className="text-xs text-indigo-300 font-semibold mb-3">
                        📂 {cat?.name ?? '-'} ({cat ? CATEGORY_TYPE_LABEL[cat.type] : '-'})
                      </p>
                      <div className="text-xs text-slate-300 space-y-1 bg-slate-900/50 p-3 rounded-lg border border-slate-700/50 mb-4">
                        <p>
                          💳 <strong>Pembayaran:</strong>{' '}
                          {PAYMENT_STATUS_LABEL[reg.payment_status ?? 'unpaid']}
                        </p>
                        {cat?.type === 'team' && (
                          <p>
                            👥 <strong>Anggota:</strong>{' '}
                            {members
                              .map((m) => athletesById.get(m.athlete_id)?.full_name ?? '-')
                              .join(', ') || '-'}
                          </p>
                        )}
                        {(status === 'rejected' || status === 'returned') &&
                          reg.rejection_reason && (
                            <p
                              className={
                                status === 'returned' ? 'text-orange-300 pt-1' : 'text-red-400 pt-1'
                              }
                            >
                              {status === 'returned' ? '↩' : '❌'}{' '}
                              <strong>Catatan Verifikator:</strong> {reg.rejection_reason}
                            </p>
                          )}
                      </div>
                    </div>

                    {reg.source === 'self' && (status === 'pending' || status === 'returned') && (
                      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-700 pt-3">
                        {status === 'returned' && (
                          <button
                            type="button"
                            onClick={() => void handleResubmitReturned(reg.id)}
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
                          >
                            🔄 Kirim Ulang Verifikasi
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCancelPending(reg.id)}
                          className="rounded-lg bg-red-600/10 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/20 border border-red-500/20 transition"
                        >
                          Batalkan Pendaftaran
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )
        ) : activeTab === 'schedule' ? (
          <div className="space-y-6">
            <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
              <label className="block text-xs text-slate-300 mb-1.5">
                Pilih Kategori untuk Melihat Bagan & Jadwal
              </label>
              <select
                value={scheduleCatId}
                onChange={(e) => setScheduleCatId(e.target.value)}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({CATEGORY_TYPE_LABEL[c.type]})
                  </option>
                ))}
              </select>
            </div>
            {scheduleCategory && matches.some((m) => m.category_id === scheduleCategory.id) ? (
              <BracketAndScheduleView
                category={scheduleCategory}
                groups={groups.filter((g) => g.category_id === scheduleCategory.id)}
                groupMembers={groupMembers}
                matches={matches.filter((m) => m.category_id === scheduleCategory.id)}
                registrationsById={verifiedRegsById}
                athletesById={athletesById}
              />
            ) : (
              <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
                Bagan dan jadwal pertandingan untuk kategori ini belum dibuat oleh panitia.
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <h2 className="text-lg font-bold">
                {role === 'club_admin' ? 'Daftar Atlet Klub' : 'Profil Atlet Pribadi'}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {role === 'club_admin' && myAthletes.length > 0 && (
                  <div className="flex rounded-lg bg-slate-800 border border-slate-700 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setAthleteViewMode('grid')}
                      className={`px-2.5 py-1 rounded-md font-semibold transition ${
                        athleteViewMode === 'grid'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      ⊞ Kotak
                    </button>
                    <button
                      type="button"
                      onClick={() => setAthleteViewMode('list')}
                      className={`px-2.5 py-1 rounded-md font-semibold transition ${
                        athleteViewMode === 'list'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      ☰ Daftar
                    </button>
                  </div>
                )}
                {(role === 'club_admin' || !selfAthleteProfile) && (
                  <button
                    type="button"
                    onClick={() => openAthleteForm()}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
                  >
                    {role === 'club_admin' ? '+ Tambah Atlet Klub' : '+ Buat Profil Atlet'}
                  </button>
                )}
              </div>
            </div>

            {role === 'club_admin' && myAthletes.length > 0 && (
              <div className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={athleteSearch}
                  onChange={(e) => setAthleteSearch(e.target.value)}
                  placeholder="Cari nama, ID PBSI, atau NIK..."
                  className="sm:col-span-2 rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
                <select
                  value={athleteGenderFilter}
                  onChange={(e) => setAthleteGenderFilter(e.target.value as 'all' | Gender)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  <option value="all">Semua Jenis Kelamin</option>
                  <option value="M">Putra (M)</option>
                  <option value="F">Putri (F)</option>
                </select>
              </div>
            )}

            {myAthletes.length === 0 ? (
              <div className="text-center bg-slate-800 p-10 rounded-xl border border-slate-700 text-slate-400">
                {role === 'club_admin'
                  ? 'Belum ada atlet di klub Anda. Tambahkan atlet terlebih dahulu sebelum mendaftar turnamen.'
                  : 'Anda belum mengisi profil atlet. Buat profil terlebih dahulu untuk mendaftar turnamen.'}
              </div>
            ) : (() => {
              const filtered = myAthletes.filter((a) => {
                if (athleteGenderFilter !== 'all' && a.gender !== athleteGenderFilter) return false
                if (!athleteSearch.trim()) return true
                const q = athleteSearch.toLowerCase()
                return (
                  a.full_name.toLowerCase().includes(q) ||
                  (a.nickname ?? '').toLowerCase().includes(q) ||
                  (a.pbsi_id ?? '').toLowerCase().includes(q) ||
                  (a.nik ?? '').toLowerCase().includes(q)
                )
              })

              if (filtered.length === 0) {
                return (
                  <div className="text-center bg-slate-800 p-8 rounded-xl border border-slate-700 text-slate-400 text-sm">
                    Tidak ada atlet yang cocok dengan pencarian.
                  </div>
                )
              }

              if (athleteViewMode === 'list') {
                return (
                  <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-700 text-slate-400">
                          <th className="p-3">Atlet</th>
                          <th className="p-3">ID PBSI / NIK</th>
                          <th className="p-3">Gender</th>
                          <th className="p-3">Klub</th>
                          <th className="p-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((a) => (
                          <tr key={a.id} className="border-b border-slate-700/50 last:border-0">
                            <td className="p-3">
                              <div className="flex items-center gap-2.5">
                                {a.photo_url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={a.photo_url}
                                    alt={a.full_name}
                                    className="w-8 h-8 rounded-full object-cover border border-slate-600 shrink-0"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-full bg-indigo-600/25 flex items-center justify-center font-bold text-indigo-300 shrink-0">
                                    {a.full_name.charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setDetailAthlete(a)}
                                  className="font-bold text-white hover:text-indigo-400 text-left"
                                >
                                  {a.full_name}
                                </button>
                              </div>
                            </td>
                            <td className="p-3 text-slate-300">
                              {a.pbsi_id || a.nik || '-'}
                            </td>
                            <td className="p-3 text-slate-300">
                              {a.gender === 'M' ? 'Putra' : 'Putri'}
                            </td>
                            <td className="p-3 text-slate-300">{a.club_name || '-'}</td>
                            <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setDetailAthlete(a)}
                                className="rounded bg-indigo-600/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-300"
                              >
                                Detail
                              </button>
                              <button
                                type="button"
                                onClick={() => openAthleteForm(a)}
                                className="rounded bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
                              >
                                Edit
                              </button>
                              {role === 'club_admin' && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteAthlete(a.id)}
                                  className="rounded bg-red-600/15 px-2.5 py-1 text-[11px] font-semibold text-red-400"
                                >
                                  Hapus
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filtered.map((a) => (
                    <div
                      key={a.id}
                      className="bg-slate-800 p-5 rounded-xl border border-slate-700 flex justify-between items-start gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {a.photo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={a.photo_url}
                            alt={a.full_name}
                            className="w-12 h-12 rounded-full object-cover border border-slate-600 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-indigo-600/25 border border-indigo-500/30 flex items-center justify-center text-base font-bold text-indigo-300 shrink-0">
                            {a.full_name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setDetailAthlete(a)}
                            className="text-base font-bold text-white hover:text-indigo-400 text-left truncate block"
                          >
                            {a.full_name}
                          </button>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {a.gender === 'M' ? 'Putra' : 'Putri'} • Lahir: {a.birth_date}
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5 truncate">
                            Klub: {a.club_name || '-'} •{' '}
                            {a.pbsi_id ? `PBSI: ${a.pbsi_id}` : a.nik ? `NIK: ${a.nik}` : '-'}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDetailAthlete(a)}
                          className="rounded-lg bg-indigo-600/20 px-2.5 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/30 transition"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => openAthleteForm(a)}
                          className="rounded-lg bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-600 transition"
                        >
                          Edit
                        </button>
                        {role === 'club_admin' && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteAthlete(a.id)}
                            className="rounded-lg bg-red-600/10 px-2.5 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-600/20 border border-red-500/20 transition"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )
            })()}
          </div>
        )}

        {showAthleteModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-lg w-full p-6 border border-slate-700 max-h-[90vh] overflow-y-auto">
              <h2 className="text-lg font-bold mb-4">
                {editingAthleteId ? 'Edit Data Atlet' : 'Tambah Data Atlet'}
              </h2>
              <form onSubmit={handleSaveAthlete} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">ID PBSI</label>
                    <input
                      type="text"
                      value={athPbsi}
                      onChange={(e) => setAthPbsi(e.target.value)}
                      placeholder="Jika ada"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      NIK (Wajib jika belum ada ID PBSI)
                    </label>
                    <input
                      type="text"
                      value={athNik}
                      onChange={(e) => setAthNik(e.target.value)}
                      placeholder="16 digit NIK"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Nama Lengkap *</label>
                    <input
                      type="text"
                      value={athName}
                      onChange={(e) => setAthName(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Nama Panggilan</label>
                    <input
                      type="text"
                      value={athNickname}
                      onChange={(e) => setAthNickname(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Jenis Kelamin</label>
                    <select
                      value={athGender}
                      onChange={(e) => setAthGender(e.target.value as Gender)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    >
                      <option value="M">Putra (M)</option>
                      <option value="F">Putri (F)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Tempat Lahir</label>
                    <input
                      type="text"
                      value={athBirthPlace}
                      onChange={(e) => setAthBirthPlace(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Tanggal Lahir *</label>
                    <input
                      type="date"
                      value={athBirthDate}
                      onChange={(e) => setAthBirthDate(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Nama PB / Klub{' '}
                    {role === 'club_admin' ? '(Otomatis & Terkunci dari Akun PB)' : ''}
                  </label>
                  <input
                    type="text"
                    value={athClub}
                    onChange={(e) => setAthClub(e.target.value)}
                    readOnly={role === 'club_admin'}
                    disabled={role === 'club_admin'}
                    placeholder="Contoh: PB Panua"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-65 disabled:cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Alamat Sesuai Identitas KTP
                  </label>
                  <textarea
                    value={athKtpAddress}
                    onChange={(e) => setAthKtpAddress(e.target.value)}
                    rows={2}
                    placeholder="Alamat lengkap sesuai KTP"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Alamat Domisili (Opsional)
                  </label>
                  <textarea
                    value={athDomicileAddress}
                    onChange={(e) => setAthDomicileAddress(e.target.value)}
                    rows={2}
                    placeholder="Kosongkan jika sama dengan KTP"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                {/* 5 Slot Upload Foto & Dokumen Persyaratan (Auto-Kompres) */}
                <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
                  <div>
                    <p className="text-xs font-bold text-indigo-300">
                      📎 Upload Foto & Berkas Persyaratan
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Semua foto/gambar otomatis dikompresi sistem agar ringan & hemat penyimpanan
                      (format gambar atau PDF maks 3 MB).
                    </p>
                  </div>

                  {/* 1. Foto Wajah */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-2.5">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        1. Foto Wajah (Terlihat Jelas)
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {athPhotoUrl ? '✓ Foto wajah tersimpan' : 'Belum diunggah'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {athPhotoUrl && (
                        <a
                          href={athPhotoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-indigo-400 hover:underline"
                        >
                          Lihat
                        </a>
                      )}
                      <label className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500">
                        {uploadingField === 'photo' ? 'Mengompres...' : 'Upload Foto'}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingField !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) void handlePhotoUpload(file)
                            e.target.value = ''
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* 2. Foto KTP */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-2.5">
                    <div>
                      <p className="text-xs font-semibold text-white">2. Foto KTP / Identitas</p>
                      <p className="text-[11px] text-slate-400">
                        {athKtpPhotoUrl ? '✓ Foto KTP tersimpan' : 'Belum diunggah'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {athKtpPhotoUrl && (
                        <a
                          href={athKtpPhotoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-indigo-400 hover:underline"
                        >
                          Lihat
                        </a>
                      )}
                      <label className="cursor-pointer rounded-lg bg-slate-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-600">
                        {uploadingField === 'ktp' ? 'Mengompres...' : 'Upload KTP'}
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          disabled={uploadingField !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) void handleDocumentUpload(file, 'ktp')
                            e.target.value = ''
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* 3. Dokumen Domisili */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-2.5">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        3. Dokumen Domisili (Opsional)
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {athDomicileDocUrl ? '✓ Berkas domisili tersimpan' : 'Sesuai persyaratan'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {athDomicileDocUrl && (
                        <a
                          href={athDomicileDocUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-indigo-400 hover:underline"
                        >
                          Lihat
                        </a>
                      )}
                      <label className="cursor-pointer rounded-lg bg-slate-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-600">
                        {uploadingField === 'domicile' ? 'Mengompres...' : 'Upload'}
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          disabled={uploadingField !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) void handleDocumentUpload(file, 'domicile')
                            e.target.value = ''
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* 4. Dokumen SK */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-2.5">
                    <div>
                      <p className="text-xs font-semibold text-white">4. Dokumen SK (Opsional)</p>
                      <p className="text-[11px] text-slate-400">
                        {athSkDocUrl ? '✓ Berkas SK tersimpan' : 'Sesuai persyaratan'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {athSkDocUrl && (
                        <a
                          href={athSkDocUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-indigo-400 hover:underline"
                        >
                          Lihat
                        </a>
                      )}
                      <label className="cursor-pointer rounded-lg bg-slate-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-600">
                        {uploadingField === 'sk' ? 'Mengompres...' : 'Upload'}
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          disabled={uploadingField !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) void handleDocumentUpload(file, 'sk')
                            e.target.value = ''
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* 5. Dokumen Lain */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          5. Dokumen Lain (Opsional)
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {athOtherDocUrl ? '✓ Dokumen tambahan tersimpan' : 'Mis. KK / Akta Lahir'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {athOtherDocUrl && (
                          <a
                            href={athOtherDocUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-indigo-400 hover:underline"
                          >
                            Lihat
                          </a>
                        )}
                        <label className="cursor-pointer rounded-lg bg-slate-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-600">
                          {uploadingField === 'other' ? 'Mengompres...' : 'Upload'}
                          <input
                            type="file"
                            accept="image/*,.pdf"
                            disabled={uploadingField !== null}
                            onChange={(e) => {
                              const file = e.target.files?.[0]
                              if (file) void handleDocumentUpload(file, 'other')
                              e.target.value = ''
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={athOtherDocLabel}
                      onChange={(e) => setAthOtherDocLabel(e.target.value)}
                      placeholder="Nama dokumen lain (mis. Kartu Keluarga / Akta Lahir)"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowAthleteModal(false)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-600 transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || uploadingField !== null}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {registerCategory && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 rounded-xl max-w-md w-full p-6 border border-slate-700 max-h-[90vh] overflow-y-auto">
              <h2 className="text-lg font-bold mb-1">Daftar: {registerCategory.name}</h2>
              <p className="text-xs text-slate-400 mb-4">
                Pendaftaran mandiri akan dikirim ke antrean verifikasi admin turnamen.
              </p>

              <form onSubmit={handleSubmitRegistration} className="space-y-4">
                {registerCategory.type === 'team' ? (
                  <>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Nama Regu</label>
                      <input
                        type="text"
                        value={regTeamName}
                        onChange={(e) => setRegTeamName(e.target.value)}
                        required
                        placeholder="Contoh: PB Panua A"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Asal Klub</label>
                      <input
                        type="text"
                        value={regTeamClub}
                        onChange={(e) => setRegTeamClub(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-2">
                        Pilih Anggota Regu ({regTeamMemberIds.length} dipilih)
                      </label>
                      <div className="max-h-40 overflow-y-auto space-y-1.5 bg-slate-900/60 p-3 rounded-lg border border-slate-700">
                        {myAthletes.map((a) => {
                          const checked = regTeamMemberIds.includes(a.id)
                          return (
                            <label
                              key={a.id}
                              className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setRegTeamMemberIds((prev) =>
                                    checked ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                                  )
                                }
                              />
                              <span>
                                {a.full_name} ({a.gender === 'M' ? 'Putra' : 'Putri'})
                              </span>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Pemain 1</label>
                      <select
                        value={regAthlete1Id}
                        onChange={(e) => setRegAthlete1Id(e.target.value)}
                        disabled={role === 'athlete'}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-70"
                      >
                        {myAthletes.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.full_name} ({a.gender === 'M' ? 'Putra' : 'Putri'})
                          </option>
                        ))}
                      </select>
                    </div>

                    {registerCategory.type === 'double' && (
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          Pemain 2 (Pasangan Ganda)
                        </label>
                        <select
                          value={regAthlete2Id}
                          onChange={(e) => setRegAthlete2Id(e.target.value)}
                          required
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                        >
                          {allAthletes
                            .filter((a) => a.id !== regAthlete1Id)
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.full_name} ({a.gender === 'M' ? 'Putra' : 'Putri'}
                                {a.club_name ? ` • ${a.club_name}` : ''})
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </>
                )}

                <div className="flex justify-end gap-3 pt-3 border-t border-slate-700">
                  <button
                    type="button"
                    onClick={() => setRegisterCategory(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-600 transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
                  >
                    {submitting ? 'Mengirim...' : 'Kirim Pendaftaran'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Modal Detail Lengkap Atlet */}
        {detailAthlete && (
          <div
            className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50"
            onClick={() => setDetailAthlete(null)}
          >
            <div
              className="bg-slate-800 rounded-2xl max-w-md w-full p-6 border border-slate-700 space-y-4 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-4">
                {detailAthlete.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={detailAthlete.photo_url}
                    alt={detailAthlete.full_name}
                    className="w-20 h-20 rounded-full object-cover border-2 border-indigo-500/40 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-indigo-600/25 border border-indigo-500/40 flex items-center justify-center text-2xl font-bold text-indigo-300 shrink-0">
                    {detailAthlete.full_name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-bold text-white">{detailAthlete.full_name}</h3>
                  {detailAthlete.nickname && (
                    <p className="text-xs text-indigo-300">Panggilan: {detailAthlete.nickname}</p>
                  )}
                  <p className="text-xs text-slate-400 mt-1">
                    PB: {detailAthlete.club_name || '-'}
                  </p>
                </div>
              </div>

              <div className="text-xs text-slate-300 space-y-2 bg-slate-900/60 p-4 rounded-xl border border-slate-700">
                <p>
                  <strong>ID PBSI:</strong> {detailAthlete.pbsi_id || '-'}
                </p>
                <p>
                  <strong>NIK:</strong> {detailAthlete.nik || '-'}
                </p>
                <p>
                  <strong>Jenis Kelamin:</strong>{' '}
                  {detailAthlete.gender === 'M' ? 'Putra (M)' : 'Putri (F)'}
                </p>
                <p>
                  <strong>Tempat, Tgl Lahir:</strong> {detailAthlete.birth_place || '-'},{' '}
                  {detailAthlete.birth_date}
                </p>
                <p>
                  <strong>Alamat KTP:</strong> {detailAthlete.ktp_address || '-'}
                </p>
                <p>
                  <strong>Alamat Domisili:</strong> {detailAthlete.domicile_address || '-'}
                </p>
                <div className="pt-2 border-t border-slate-700/70 space-y-1.5">
                  <p className="font-bold text-indigo-300">Berkas Persyaratan:</p>
                  <div className="flex flex-wrap gap-2">
                    {detailAthlete.ktp_photo_url && (
                      <a
                        href={detailAthlete.ktp_photo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                      >
                        🪪 Foto KTP
                      </a>
                    )}
                    {detailAthlete.domicile_doc_url && (
                      <a
                        href={detailAthlete.domicile_doc_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                      >
                        📄 Domisili
                      </a>
                    )}
                    {detailAthlete.sk_doc_url && (
                      <a
                        href={detailAthlete.sk_doc_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                      >
                        📜 Dokumen SK
                      </a>
                    )}
                    {detailAthlete.other_doc_url && (
                      <a
                        href={detailAthlete.other_doc_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:underline"
                      >
                        📎 {detailAthlete.other_doc_label || 'Dokumen Lain'}
                      </a>
                    )}
                    {!detailAthlete.ktp_photo_url &&
                      !detailAthlete.domicile_doc_url &&
                      !detailAthlete.sk_doc_url &&
                      !detailAthlete.other_doc_url && (
                        <span className="text-slate-500">Belum ada berkas tambahan.</span>
                      )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailAthlete
                    setDetailAthlete(null)
                    openAthleteForm(target)
                  }}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Edit Data
                </button>
                <button
                  type="button"
                  onClick={() => setDetailAthlete(null)}
                  className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
                >
                  Tutup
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
