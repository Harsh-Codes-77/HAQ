import { Request, Response, NextFunction } from 'express'
import { supabase } from '../services/supabase.js'
import { clerkClient } from '@clerk/clerk-sdk-node'
import { logAdminAction } from '../services/auditLogger.js'

/**
 * Valid admin roles mapped from Clerk metadata
 */
const VALID_ADMIN_ROLES = ['super_admin', 'kyc_reviewer', 'finance', 'dispute_admin']

/**
 * Base middleware: Ensures the user exists in `admin_users` table.
 * If not, falls back to fetching their Clerk profile to sync.
 * Also logs all mutation requests (POST/PUT/DELETE).
 */
export const requireAdmin = async (req: any, res: Response, next: NextFunction) => {
  const clerkId = req.headers['authorization']?.split(' ')[1]

  if (!clerkId) {
    return res.status(401).json({ error: 'Unauthorized: Missing Clerk ID' })
  }

  let { data: adminUser, error } = await supabase
    .from('admin_users')
    .select('id, role, is_active')
    .eq('clerk_id', clerkId)
    .single()

  // Fallback: If webhook hasn't fired in dev environments, the user won't exist
  if (error || !adminUser) {
    try {
      const clerkUser = await clerkClient.users.getUser(clerkId)
      if (clerkUser) {
        let rawRole = (clerkUser.publicMetadata?.role as string) || (clerkUser.unsafeMetadata?.role as string)
        
        // Backwards compatibility: map legacy 'admin' to 'super_admin'
        if (rawRole === 'admin') rawRole = 'super_admin'
        
        if (rawRole && VALID_ADMIN_ROLES.includes(rawRole)) {
          const primaryEmail = clerkUser.emailAddresses[0]?.emailAddress || ''
          const fullName = `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim()
          
          const { data: upsertData, error: upsertError } = await supabase
            .from('admin_users')
            .upsert({
              clerk_id: clerkId,
              email: primaryEmail,
              name: fullName,
              role: rawRole,
              is_active: true,
              last_login: new Date().toISOString()
            }, { onConflict: 'clerk_id' })
            .select('id, role, is_active')
            .single()

          if (!upsertError && upsertData) {
            adminUser = upsertData
            error = null
          }
        }
      }
    } catch (clerkErr) {
      console.error('[adminMiddleware] Failed to sync missing admin user from Clerk:', clerkErr)
    }
  }

  if (error || !adminUser || !adminUser.is_active) {
    return res.status(401).json({ error: 'Unauthorized: Admin user not found or inactive' })
  }

  req.clerkId = clerkId
  req.adminUser = adminUser

  // Automatically log all non-GET requests to the audit ledger
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    logAdminAction({
      adminId: adminUser.id,
      actionType: `API_${req.method}_${req.originalUrl.split('?')[0]}`,
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent']
    }).catch((err) => console.error('Failed to log admin action:', err))
  }

  next()
}

/**
 * Enforces specific sub-roles. Must be used AFTER requireAdmin.
 */
export const requireRole = (allowedRoles: string[]) => {
  return (req: any, res: Response, next: NextFunction) => {
    if (!req.adminUser) {
      return res.status(401).json({ error: 'Unauthorized: No admin user in request context' })
    }
    
    // super_admin always has access, otherwise check exact role
    if (req.adminUser.role !== 'super_admin' && !allowedRoles.includes(req.adminUser.role)) {
      return res.status(403).json({ error: `Forbidden: Requires one of [${allowedRoles.join(', ')}]` })
    }
    
    next()
  }
}

