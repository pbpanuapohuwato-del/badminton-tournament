import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/utils/database.types'

/**
 * Dijalankan sebelum setiap route render (Next 16 `proxy`, bukan `middleware`).
 * Tugasnya hanya dua: refresh session Supabase, dan memblokir /dashboard
 * untuk pengunjung anonim. Otorisasi per-role tetap ditegakkan di server
 * component, bukan di sini.
 */
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // getUser() memvalidasi token ke Supabase Auth. Jangan pakai getSession()
  // di sini, karena itu hanya membaca cookie tanpa verifikasi.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  const withCookies = (response: NextResponse) => {
    for (const cookie of supabaseResponse.cookies.getAll()) {
      response.cookies.set(cookie)
    }
    return response
  }

  if (!user && (pathname.startsWith('/dashboard') || pathname.startsWith('/pilih-peran'))) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    return withCookies(NextResponse.redirect(url))
  }

  if (user && pathname === '/login') {
    const url = request.nextUrl.clone()
    url.pathname = '/pilih-peran'
    url.search = ''
    return withCookies(NextResponse.redirect(url))
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
