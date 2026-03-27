import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'

dotenv.config()

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY
const supabaseKey = supabaseServiceRoleKey || supabaseAnonKey

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing SUPABASE_URL and Supabase key in environment variables')
}

if (!supabaseServiceRoleKey) {
  console.warn('[supabase] SUPABASE_SERVICE_ROLE_KEY is not set. Backend writes may fail when RLS is enabled.')
}

export const supabase = createClient(supabaseUrl, supabaseKey)
