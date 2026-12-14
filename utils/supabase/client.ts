import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/utils/database.types'

let singleton: SupabaseClient<Database> | null = null

/**
 * Klien browser bersifat singleton: instance yang sama dikembalikan di
 * setiap pemanggilan, sehingga aman dijadikan dependency useEffect.
 */
export function createClient() {
  if (!singleton) {
    singleton = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  }

  return singleton
}
