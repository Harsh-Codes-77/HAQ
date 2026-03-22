import { Router } from 'express'
import { supabase } from '../services/supabase.js'
import { clerkClient } from '@clerk/clerk-sdk-node'

const router = Router()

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
        const role = (clerkUser.unsafeMetadata?.role as string) || 'builder'
        
        const { data: upsertData, error: upsertError } = await supabase
          .from('users')
          .upsert({
            clerk_id: req.clerkId,
            email: primaryEmail,
            full_name: fullName,
            role: role,
            categories: categories,
            is_active: true
          }, { onConflict: 'clerk_id' })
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

export default router
