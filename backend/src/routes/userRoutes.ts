import { Router } from 'express'
import { supabase } from '../services/supabase.js'
import { clerkClient } from '@clerk/clerk-sdk-node'

const router = Router()

const normalizeRole = (rawRole?: unknown) => {
  if (typeof rawRole !== 'string') return null
  const role = rawRole.toLowerCase()
  if (role === 'builder' || role === 'contractor' || role === 'admin') return role
  if (role === 'super_admin' || role === 'kyc_reviewer' || role === 'finance' || role === 'dispute_admin') return 'admin'
  return null
}

// Middleware to mock auth checks. In reality, you'd use Clerk SDK's `requireAuth()`
// but our Express app currently doesn't have the full Clerk middleware attached.
// We'll pass `Authorization` header from the frontend bearing the clerk_id or token.
const requireClerkId = (req: any, res: any, next: any) => {
  const clerkId = req.headers['authorization']?.split(' ')[1] // Bearer <clerk_id>
  if (!clerkId) {
    return res.status(401).json({ error: 'Unauthorized: Missing Clerk ID' })
  }
  req.clerkId = clerkId
  next()
}

// GET /api/users/me
// Fetch the current user's profile from Supabase
router.get('/me', requireClerkId, async (req: any, res: any) => {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('clerk_id', req.clerkId)
    .single()

  if (error || !data) {
    return res.status(404).json({ error: 'User not found in database. Still syncing?' })
  }

  return res.status(200).json(data)
})

// PUT /api/users/categories
// Update only the categories array for the currently authenticated user
router.put('/categories', requireClerkId, async (req: any, res: any) => {
  const { categories } = req.body

  if (!Array.isArray(categories)) {
     return res.status(400).json({ error: 'Categories must be an array of strings' })
  }

  let { data, error } = await supabase
    .from('users')
    .update({ categories })
    .eq('clerk_id', req.clerkId)
    .select()

  // Fallback: If webhook hasn't fired in dev environments, the user won't exist
  // We manually fetch from Clerk and upsert them
  if (error || !data || data.length === 0) {
    try {
      const clerkUser = await clerkClient.users.getUser(req.clerkId)
      if (clerkUser) {
        const primaryEmail = clerkUser.emailAddresses[0]?.emailAddress || ''
        const fullName = `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim()
          const role = normalizeRole(clerkUser.publicMetadata?.role) || normalizeRole(clerkUser.unsafeMetadata?.role)

        const upsertPayload: Record<string, unknown> = {
          clerk_id: req.clerkId,
          email: primaryEmail,
          full_name: fullName,
          categories: categories,
          is_active: true,
        }
        if (role) {
          upsertPayload.role = role
        }
        
        const { data: upsertData, error: upsertError } = await supabase
          .from('users')
          .upsert(upsertPayload, { onConflict: 'clerk_id' })
          .select()

        if (!upsertError && upsertData && upsertData.length > 0) {
           return res.status(200).json({ success: true, user: upsertData[0] })
        }
      }
    } catch (clerkErr) {
      console.error('Failed to fallback sync missing user from Clerk:', clerkErr)
    }

    console.error('Failed to update categories:', error)
    return res.status(500).json({ error: 'Failed to update categories in database' })
  }

  return res.status(200).json({ success: true, user: data[0] })
})

// GET /api/users/unsubscribe
// Public route to unsubscribe a user from login/marketing alerts
router.get('/unsubscribe', async (req: any, res: any) => {
  const email = req.query.email

  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'Email parameter is required' })
  }

  const { data, error } = await supabase
    .from('users')
    .update({ unsubscribed_from_alerts: true })
    .eq('email', email)
    .select()

  if (error) {
    console.error('Failed to unsubscribe user:', error)
    return res.status(500).json({ error: 'Database error while parsing unsubscribe' })
  }

  return res.status(200).json({ success: true, message: 'Unsubscribed successfully.' })
})

// POST /api/users/set-role
// Update user role in Clerk publicMetadata + DB
router.post('/set-role', requireClerkId, async (req: any, res: any) => {
  const { role } = req.body
  const clerkId = req.clerkId

  if (!['builder', 'contractor'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role. Must be builder or contractor.' })
  }

  try {
    // Update Clerk publicMetadata
    await clerkClient.users.updateUser(clerkId, {
      publicMetadata: { role },
      unsafeMetadata: { role },
    })

    // Upsert user in DB with new role
    const clerkUser = await clerkClient.users.getUser(clerkId)
    const email = clerkUser.emailAddresses[0]?.emailAddress || `${clerkId}@placeholder.local`
    const fullName = `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim() || 'User'

    const { data, error } = await supabase
      .from('users')
      .upsert(
        { clerk_id: clerkId, email, full_name: fullName, role, is_active: true, updated_at: new Date().toISOString() },
        { onConflict: 'clerk_id' }
      )
      .select('id, role')
      .single()

    if (error) {
      console.error('DB role update error:', error)
      return res.status(500).json({ error: 'Failed to update role in database' })
    }

    return res.json({ success: true, role, user_id: data.id })
  } catch (err: any) {
    console.error('POST /api/users/set-role error:', err)
    return res.status(500).json({ error: err.message || 'Failed to set role' })
  }
})

export default router

