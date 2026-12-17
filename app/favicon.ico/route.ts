import { NextResponse } from 'next/server'

const FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f2557"/><text x="32" y="40" text-anchor="middle" fill="#fbbf24" font-family="Arial,sans-serif" font-size="22" font-weight="bold">PBSI</text></svg>`

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (supabaseUrl && anonKey) {
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/app_settings?id=eq.1&select=logo_url`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        next: { revalidate: 30 },
      })
      if (res.ok) {
        const rows = (await res.json()) as { logo_url?: string | null }[]
        const logoUrl = rows[0]?.logo_url
        if (logoUrl) {
          return NextResponse.redirect(logoUrl, 307)
        }
      }
    } catch {
      // Fall through to SVG badge
    }
  }

  return new NextResponse(FALLBACK_SVG, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=300',
    },
  })
}
