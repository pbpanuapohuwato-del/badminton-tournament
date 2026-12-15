/**
 * Mengubah ukuran dan melakukan center-crop gambar menjadi persegi (1:1)
 * di sisi klien sebelum diunggah ke Supabase Storage, sehingga pengguna
 * dapat mengunggah foto berukuran besar tanpa perlu memperkecilnya manual.
 */
export async function resizeAndCropSquareImage(
  file: File,
  targetSize = 512,
  quality = 0.85
): Promise<File> {
  const objectUrl = URL.createObjectURL(file)

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Gagal membaca file gambar.'))
      image.src = objectUrl
    })

    const minSide = Math.min(img.width, img.height)
    const sx = (img.width - minSide) / 2
    const sy = (img.height - minSide) / 2

    const canvas = document.createElement('canvas')
    canvas.width = targetSize
    canvas.height = targetSize

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.')
    }

    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality)
    )

    if (!blob) {
      throw new Error('Gagal mengonversi gambar.')
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo'
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

/**
 * Mengubah ukuran gambar sambil mempertahankan rasio asli (tidak di-crop),
 * ideal untuk Poster Turnamen dan gambar QRIS agar tetap tajam & ringan.
 */
export async function resizePreserveAspectImage(
  file: File,
  maxDimension = 1280,
  quality = 0.86
): Promise<File> {
  const objectUrl = URL.createObjectURL(file)

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Gagal membaca file gambar.'))
      image.src = objectUrl
    })

    const longest = Math.max(img.width, img.height)
    const scale = longest > maxDimension ? maxDimension / longest : 1
    const targetW = Math.max(1, Math.round(img.width * scale))
    const targetH = Math.max(1, Math.round(img.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.')
    }

    ctx.drawImage(img, 0, 0, targetW, targetH)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality)
    )

    if (!blob) {
      throw new Error('Gagal mengonversi gambar.')
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image'
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

/**
 * Mempersiapkan dokumen (KTP / Domisili / SK / Dokumen Lain) sebelum diunggah:
 * - File gambar (JPG/PNG/WebP/HEIC) otomatis dikompresi ke WebP (maks 1200px, kualitas 0.80)
 *   agar sangat hemat penyimpanan tetapi tetap terbaca tajam.
 * - File PDF diizinkan langsung (maks 3 MB).
 */
export async function prepareDocumentUpload(
  file: File
): Promise<{ file: File; ext: string; contentType: string }> {
  if (file.type.startsWith('image/')) {
    const compressed = await resizePreserveAspectImage(file, 1200, 0.8)
    return { file: compressed, ext: 'webp', contentType: 'image/webp' }
  }

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    if (file.size > 3 * 1024 * 1024) {
      throw new Error('Ukuran file PDF maksimal 3 MB. Silakan perkecil atau unggah dalam bentuk foto.')
    }
    return { file, ext: 'pdf', contentType: 'application/pdf' }
  }

  throw new Error('Format berkas harus berupa gambar (JPG/PNG/WebP) atau PDF.')
}
