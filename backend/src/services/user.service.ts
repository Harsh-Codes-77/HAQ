import { clerkClient } from '@clerk/clerk-sdk-node'
import { supabase } from './supabase.js'

type DbUser = {
  id: string
  role: 'builder' | 'contractor' | 'admin' | null
  full_name: string
  email: string
  is_active?: boolean
  city?: string
  state?: string
  bio?: string
  gst_number?: string
  aadhaar_verified?: boolean
  specializations?: string[]
  profile_photo_url?: string
  bank_account_masked?: string
  available_for_work?: boolean
  experience_level?: string
  years_experience?: number
  profile_completion?: number
}

const normalizeRole = (rawRole?: unknown): DbUser['role'] => {
  if (typeof rawRole !== 'string') return null
  const role = rawRole.toLowerCase()
  if (role === 'builder' || role === 'contractor' || role === 'admin') return role
  if (role === 'super_admin' || role === 'kyc_reviewer' || role === 'finance' || role === 'dispute_admin') return 'admin'
  return null
}

export async function syncAndGetUser(clerkUserId: string): Promise<DbUser> {
  // 1. Check DB first to avoid unnecessary Clerk API calls
  const { data: existingUser } = await supabase
    .from('users')
    .select('id, role, full_name, email, is_active, city, state, bio, gst_number, aadhaar_verified, specializations, profile_photo_url, bank_account_masked, available_for_work, experience_level, years_experience, profile_completion')
    .eq('clerk_id', clerkUserId)
    .single()

  if (existingUser) {
    if (existingUser.is_active === false) {
      throw new Error('Account suspended')
    }

    return {
      ...existingUser,
      role: normalizeRole(existingUser.role),
    }
  }

  // 2. Fetch from Clerk only if missing from DB
  let clerkUser
  try {
    clerkUser = await clerkClient.users.getUser(clerkUserId)
  } catch (clerkErr: any) {
    console.error(`Clerk fetch failed for ${clerkUserId}:`, clerkErr.message)
    throw new Error(`Auth service unavailable: ${clerkErr.message}`)
  }

  const clerkMeta = clerkUser.publicMetadata as { role?: string }
  const metadataRole = clerkMeta?.role || (clerkUser.unsafeMetadata?.role as string | undefined)
  const role = normalizeRole(metadataRole)

  const upsertPayload: Record<string, unknown> = {
    clerk_id: clerkUserId,
    email: clerkUser.emailAddresses[0]?.emailAddress || `${clerkUserId}@placeholder.local`,
    full_name: `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim() || 'User',
    updated_at: new Date().toISOString(),
  }

  // Do not force a default role; keep null when metadata is absent so onboarding can handle role selection.
  if (role) {
    upsertPayload.role = role
  }

  const { data: dbUser, error } = await supabase
    .from('users')
    .upsert(
      upsertPayload,
      { onConflict: 'clerk_id' },
    )
    .select('id, role, full_name, email, is_active, city, state, bio, gst_number, aadhaar_verified, specializations, profile_photo_url, bank_account_masked, available_for_work, experience_level, years_experience, profile_completion')
    .single()

  if (error || !dbUser) {
    console.error(`Supabase sync failed for ${clerkUserId}:`, error?.message)
    throw new Error(`User sync failed: ${error?.message || 'Unknown error'}`)
  }

  if (dbUser.is_active === false) {
    throw new Error('Account suspended')
  }

  return {
    ...dbUser,
    role: normalizeRole(dbUser.role),
  }
}
