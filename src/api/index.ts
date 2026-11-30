import { createDemoApi } from './demoApi'
import { createSupabaseApi } from './supabaseApi'
import type { Api } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Zonder Supabase-gegevens draait de app in demo-modus (gegevens in de browser). */
export const api: Api = url && key ? createSupabaseApi(url, key) : createDemoApi()
export type { Api } from './types'
