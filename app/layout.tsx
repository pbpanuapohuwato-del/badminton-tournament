import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

async function fetchAppBranding(): Promise<{
  title: string
  logoUrl: string | null
  version: string
}> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !anonKey) {
    return { title: 'BADMINTON PLANNER - PBSI POHUWATO', logoUrl: null, version: '1' }
  }
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/app_settings?id=eq.1&select=app_title,logo_url,updated_at`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        next: { revalidate: 30 },
      }
    )
    if (!res.ok) {
      return { title: 'BADMINTON PLANNER - PBSI POHUWATO', logoUrl: null, version: '1' }
    }
    const rows = (await res.json()) as {
      app_title?: string | null
      logo_url?: string | null
      updated_at?: string | null
    }[]
    const row = rows[0]
    return {
      title: row?.app_title || 'BADMINTON PLANNER - PBSI POHUWATO',
      logoUrl: row?.logo_url || null,
      version: row?.updated_at ? String(new Date(row.updated_at).getTime()) : '1',
    }
  } catch {
    return { title: 'BADMINTON PLANNER - PBSI POHUWATO', logoUrl: null, version: '1' }
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const branding = await fetchAppBranding()
  const iconHref = branding.logoUrl
    ? `${branding.logoUrl}${branding.logoUrl.includes('?') ? '&' : '?'}v=${branding.version}`
    : '/favicon.ico'

  return {
    title: branding.title,
    description: 'Sistem manajemen turnamen bulutangkis resmi PBSI Pohuwato',
    icons: {
      icon: [{ url: iconHref }],
      shortcut: [{ url: iconHref }],
      apple: [{ url: iconHref }],
    },
  }
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  )
}
