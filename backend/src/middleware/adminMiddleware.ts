import { Request, Response, NextFunction } from 'express'
import { supabase } from '../services/supabase.js'

/**
 * Middleware that extracts clerk_id from Authorization header
 * and verifies the user has admin role in Supabase.
 */
export const requireAdmin = async (req: any, res: Response, next: NextFunction) => {
  const clerkId = req.headers['authorization']?.split(' ')[1]

  if (!clerkId) {
    return res.status(401).json({ error: 'Unauthorized: Missing Clerk ID' })
  }

  const { data: user, error } = await supabase
    .from('users')
    .select('id, role, is_active')
    .eq('clerk_id', clerkId)
    .single()

  if (error || !user) {
    return res.status(401).json({ error: 'Unauthorized: User not found' })
  }

  if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden: Admin access required' })
  }

  req.clerkId = clerkId
  req.adminUser = user
  next()
}
