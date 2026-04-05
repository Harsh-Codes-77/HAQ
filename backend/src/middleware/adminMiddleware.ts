import { Request, Response, NextFunction } from 'express'
import { clerkClient } from '@clerk/clerk-sdk-node'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'
import { logAdminAction } from '../services/auditLogger.js'

const LEGACY_ADMIN_ROLES = ['super_admin', 'kyc_reviewer', 'finance', 'dispute_admin']

const getLegacyRoleFromRaw = (role?: unknown) => {
  if (typeof role !== 'string') return null
  const normalized = role.toLowerCase()
  if (LEGACY_ADMIN_ROLES.includes(normalized)) return normalized
  if (normalized === 'admin') return 'super_admin'
  return null
}

const normalizeLegacyRole = (role?: unknown) => {
  return getLegacyRoleFromRaw(role) || 'super_admin'
}

/**
 * Base middleware: Authorizes admin access via `users.role = 'admin'`.
 * Keeps `admin_users` in sync for legacy audit foreign-key compatibility.
 * Also logs all mutation requests (POST/PUT/DELETE).
 */
export const requireAdmin = async (req: any, res: Response, next: NextFunction) => {
  const clerkId = req.headers['authorization']?.split(' ')[1]

  if (!clerkId) {
    return res.status(401).json({ error: 'Unauthorized: Missing Clerk ID' })
  }

  const headerRole = req.headers['x-admin-role']
  let appUser
  let legacyRole = normalizeLegacyRole(headerRole)

  try {
    appUser = await syncAndGetUser(clerkId)
  } catch (err: any) {
    console.error('[adminMiddleware] Failed to sync user:', err?.message || err)
    return res.status(500).json({ error: err?.message || 'Failed to authenticate admin user' })
  }

  if (!appUser) {
    return res.status(403).json({ error: 'Forbidden: Admin access required' })
  }

  if (appUser.role !== 'admin') {
    try {
      const clerkUser = await clerkClient.users.getUser(clerkId)
      const metadataRole =
        (clerkUser.publicMetadata?.role as string | undefined) ||
        (clerkUser.unsafeMetadata?.role as string | undefined)

      const derivedLegacyRole = getLegacyRoleFromRaw(metadataRole)
      if (!derivedLegacyRole) {
        return res.status(403).json({ error: 'Forbidden: Admin access required' })
      }

      const { error: promoteError } = await supabase
        .from('users')
        .update({ role: 'admin', updated_at: new Date().toISOString() })
        .eq('id', appUser.id)

      if (promoteError) {
        console.error('[adminMiddleware] Failed to promote legacy admin user:', promoteError)
        return res.status(500).json({ error: 'Failed to initialize admin profile' })
      }

      appUser = {
        ...appUser,
        role: 'admin',
      }

      if (!headerRole) {
        legacyRole = derivedLegacyRole
      }
    } catch (clerkErr: any) {
      console.error('[adminMiddleware] Failed Clerk admin role lookup:', clerkErr?.message || clerkErr)
      return res.status(403).json({ error: 'Forbidden: Admin access required' })
    }
  }

  const { data: adminUser, error: adminError } = await supabase
    .from('admin_users')
    .upsert(
      {
        clerk_id: clerkId,
        email: appUser.email,
        name: appUser.full_name,
        role: legacyRole,
        is_active: true,
        last_login: new Date().toISOString(),
      },
      { onConflict: 'clerk_id' },
    )
    .select('id, role, is_active')
    .single()

  if (adminError || !adminUser || !adminUser.is_active) {
    console.error('[adminMiddleware] Failed to sync admin_users row:', adminError)
    return res.status(500).json({ error: 'Failed to initialize admin session' })
  }

  req.clerkId = clerkId
  req.adminUser = {
    ...adminUser,
    app_user_id: appUser.id,
  }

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

