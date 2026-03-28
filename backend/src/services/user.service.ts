import { clerkClient } from '@clerk/clerk-sdk-node'
import { supabase } from './supabase.js'

type DbUser = {
  id: string
  role: string
  full_name: string
  email: string
}

const normalizeRole = (rawRole?: string) => {
  if (rawRole === 'builder' || rawRole === 'contractor' || rawRole === 'admin') return rawRole
  return 'builder'
}

export async function syncAndGetUser(clerkUserId: string): Promise<DbUser> {
  // 1. Check DB first to avoid unnecessary Clerk API calls
  const { data: existingUser } = await supabase
    .from('users')
    .select('id, role, full_name, email')
    .eq('clerk_id', clerkUserId)
    .single()

  if (existingUser) {
    return existingUser
  }

  // 2. Fetch from Clerk only if missing from DB
  let clerkUser
  try {
    clerkUser = await clerkClient.users.getUser(clerkUserId)
  } catch (clerkErr: any) {
    console.error(`Clerk fetch failed for ${clerkUserId}:`, clerkErr.message)
    throw new Error(`Auth service unavailable: ${clerkErr.message}`)
  }

  const metadataRole = (clerkUser.publicMetadata?.role as string) || (clerkUser.unsafeMetadata?.role as string)
  const role = normalizeRole(metadataRole)

  const { data: dbUser, error } = await supabase
    .from('users')
    .upsert(
      {
        clerk_id: clerkUserId,
        email: clerkUser.emailAddresses[0]?.emailAddress || `${clerkUserId}@placeholder.local`,
        full_name: `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim() || 'User',
        role,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'clerk_id' },
    )
    .select('id, role, full_name, email')
    .single()

  if (error || !dbUser) {
    console.error(`Supabase sync failed for ${clerkUserId}:`, error?.message)
    throw new Error(`User sync failed: ${error?.message || 'Unknown error'}`)
  }

  return dbUser
}
