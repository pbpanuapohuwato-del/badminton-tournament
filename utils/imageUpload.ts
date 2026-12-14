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
