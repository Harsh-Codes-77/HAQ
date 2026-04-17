import { Router } from 'express'
import { clerkClient } from '@clerk/clerk-sdk-node'
import { supabase } from '../services/supabase.js'
import { requireAdmin } from '../middleware/adminMiddleware.js'
import { logAdminAction } from '../services/auditLogger.js'
import { syncAndGetUser } from '../services/user.service.js'
import { logAudit } from '../services/audit.service.js'

const router = Router()

const SETTINGS_DEFAULTS = {
  id: 'default',
  platform_fee_percentage: 2.5,
  minimun_project_value: 50000,
  dispute_timeout_days: 14,
  maintenance_mode: false,
  kyc_required: true,
  auto_release_escrow: false,
}

const REQUIRED_PLATFORM_SETTINGS = [
  'platform_fee_percentage',
  'min_project_value',
  'dispute_timeout_days',
  'dispute_sla_hours',
  'maintenance_mode',
  'kyc_required',
  'auto_release_escrow',
]

const tdsChallanStore = new Map<string, { challanUrl: string; uploadedAt: string }>()
const form16AStore = new Map<string, { generatedAt: string }>()

const RESOLVED_DISPUTE_STATUSES = ['resolved_builder', 'resolved_contractor']

const isMissingRelationError = (error: any) => {
  return error?.code === '42P01' || /relation .* does not exist/i.test(String(error?.message || ''))
}

const isMissingColumnError = (error: any) => {
  return error?.code === '42703' || /column .* does not exist/i.test(String(error?.message || ''))
}

const isMissingJoinError = (error: any) => {
  return error?.code === 'PGRST200' || /relationship/i.test(String(error?.message || ''))
}

const formatMonthKey = (dateLike: string | Date) => {
  const date = new Date(dateLike)
  if (Number.isNaN(date.getTime())) return null
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

const buildMonthBuckets = (monthCount = 6) => {
  const now = new Date()
  const buckets: Array<{ key: string; label: string; start: Date; end: Date }> = []

  for (let i = monthCount - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1)
    buckets.push({
      key: formatMonthKey(start)!,
      label: start.toLocaleString('en-IN', { month: 'short' }),
      start,
      end,
    })
  }

  return buckets
}

const getPendingKycCount = async () => {
  const { count: submissionsCount, error: submissionsError } = await supabase
    .from('kyc_submissions')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')

  if (!submissionsError && (submissionsCount || 0) > 0) {
    return submissionsCount || 0
  }

  if (submissionsError && !isMissingRelationError(submissionsError)) {
    throw submissionsError
  }

  const { data: pendingDocs, error: docsError } = await supabase
    .from('kyc_documents')
    .select('user_id')
    .eq('status', 'pending')

  if (docsError) {
    if (isMissingRelationError(docsError)) return 0
    throw docsError
  }

  return new Set((pendingDocs || []).map((row: any) => row.user_id).filter(Boolean)).size
}

const toNumber = (value: string | null | undefined, fallback: number) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const toBoolean = (value: string | null | undefined, fallback: boolean) => {
  if (value === null || value === undefined) return fallback
  const normalized = value.toLowerCase()
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true
  if (['false', '0', 'no', 'off'].includes(normalized)) return false
  return fallback
}

const formatCompactInr = (amount: number) => {
  const value = Number(amount || 0)
  if (!Number.isFinite(value)) return '₹0'

  const sign = value < 0 ? '-' : ''
  const absolute = Math.abs(value)
  const compact = (num: number) => Number(num.toFixed(1)).toString()

  if (absolute >= 10000000) return `₹${sign}${compact(absolute / 10000000)}Cr`
  if (absolute >= 100000) return `₹${sign}${compact(absolute / 100000)}L`
  if (absolute >= 1000) return `₹${sign}${compact(absolute / 1000)}k`
  return `₹${sign}${Math.round(absolute)}`
}

const mapPlatformSettings = (rows: Array<{ key: string; value: string }>) => {
  const map = new Map(rows.map((row) => [row.key, row.value]))
  const disputeHours = toNumber(map.get('dispute_sla_hours'), SETTINGS_DEFAULTS.dispute_timeout_days * 24)

  return {
    id: SETTINGS_DEFAULTS.id,
    platform_fee_percentage: toNumber(map.get('platform_fee_percentage'), SETTINGS_DEFAULTS.platform_fee_percentage),
    minimun_project_value: toNumber(map.get('min_project_value'), SETTINGS_DEFAULTS.minimun_project_value),
    dispute_timeout_days: toNumber(
      map.get('dispute_timeout_days'),
      Math.max(1, Math.round(disputeHours / 24))
    ),
    maintenance_mode: toBoolean(map.get('maintenance_mode'), SETTINGS_DEFAULTS.maintenance_mode),
    kyc_required: toBoolean(map.get('kyc_required'), SETTINGS_DEFAULTS.kyc_required),
    auto_release_escrow: toBoolean(map.get('auto_release_escrow'), SETTINGS_DEFAULTS.auto_release_escrow),
  }
}

const getMonthBounds = (offsetMonths = 0) => {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths, 1, 0, 0, 0, 0))
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1, 0, 0, 0, 0))
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  }
}

const percentChange = (current: number, previous: number) => {
  if (!Number.isFinite(previous) || previous === 0) {
    return current > 0 ? 100 : 0
  }
  return Number((((current - previous) / previous) * 100).toFixed(2))
}

const parseLimit = (raw: unknown, fallback: number, max = 100) => {
  const parsed = Number.parseInt(String(raw || ''), 10)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.min(parsed, max)
}

const addHours = (date: Date, hours: number) => new Date(date.getTime() + hours * 60 * 60 * 1000)

const getPeriodRange = (periodRaw: string | undefined, customFrom?: string, customTo?: string) => {
  const now = new Date()
  const period = String(periodRaw || '30d').toLowerCase()

  if (period === 'custom' && customFrom && customTo) {
    const start = new Date(customFrom)
    const end = addHours(new Date(customTo), 24)
    return { start, end, bucket: 'day' as const }
  }

  if (period === '7d' || period === 'last_7_days') {
    return { start: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), end: now, bucket: 'day' as const }
  }

  if (period === '90d' || period === 'last_3_months') {
    return { start: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000), end: now, bucket: 'week' as const }
  }

  if (period === 'year' || period === 'this_year') {
    return {
      start: new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0)),
      end: now,
      bucket: 'month' as const,
    }
  }

  return { start: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), end: now, bucket: 'day' as const }
}

const getBucketKey = (dateLike: string | Date, bucket: 'day' | 'week' | 'month') => {
  const date = new Date(dateLike)
  if (Number.isNaN(date.getTime())) return null

  if (bucket === 'day') {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
  }

  if (bucket === 'month') {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
  }

  // ISO week key
  const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const dayNum = tmp.getUTCDay() || 7
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1))
  const week = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
  return `${tmp.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

const buildBucketSeries = (
  start: Date,
  end: Date,
  bucket: 'day' | 'week' | 'month',
) => {
  const rows: Array<{ key: string; label: string }> = []
  const cursor = new Date(start)

  while (cursor <= end) {
    const key = getBucketKey(cursor, bucket)
    if (key) {
      let label = key
      if (bucket === 'day') {
        label = cursor.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
      } else if (bucket === 'week') {
        const [, wk = 'W'] = key.split('-')
        label = wk
      } else {
        label = cursor.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
      }
      if (!rows.some((row) => row.key === key)) {
        rows.push({ key, label })
      }
    }

    if (bucket === 'day') cursor.setUTCDate(cursor.getUTCDate() + 1)
    else if (bucket === 'week') cursor.setUTCDate(cursor.getUTCDate() + 7)
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }

  return rows
}

// POST /api/admin/bootstrap-admin
// Allows first-admin bootstrap or guarded admin promotion.
router.post('/bootstrap-admin', async (req: any, res: any) => {
  try {
    const bodyEmail = String(req.body?.email || '').trim().toLowerCase()
    const bodySecret = String(req.body?.secret || '').trim()
    const expectedSecret = String(process.env.ADMIN_BOOTSTRAP_SECRET || '').trim()

    // New bootstrap flow: no auth, guarded by ADMIN_BOOTSTRAP_SECRET + email.
    if (bodyEmail && bodySecret) {
      if (!expectedSecret || bodySecret !== expectedSecret) {
        return res.status(403).json({ error: 'Invalid bootstrap secret' })
      }

      const { data: targetUser, error: targetUserError } = await supabase
        .from('users')
        .select('id, clerk_id, email, full_name')
        .eq('email', bodyEmail)
        .single()

      if (targetUserError || !targetUser) {
        return res.status(404).json({ error: 'User not found for provided email' })
      }

      const { error: promoteError } = await supabase
        .from('users')
        .update({ role: 'admin', updated_at: new Date().toISOString() })
        .eq('id', targetUser.id)

      if (promoteError) {
        console.error('bootstrap-admin secret mode promote error:', promoteError)
        return res.status(500).json({ error: 'Failed to promote user to admin' })
      }

      if (targetUser.clerk_id) {
        try {
          const clerkUser = await clerkClient.users.getUser(targetUser.clerk_id)
          await clerkClient.users.updateUser(targetUser.clerk_id, {
            publicMetadata: { ...(clerkUser.publicMetadata || {}), role: 'admin' },
            unsafeMetadata: { ...(clerkUser.unsafeMetadata || {}), role: 'admin' },
          })
        } catch (clerkErr) {
          console.error('bootstrap-admin secret mode Clerk sync failed:', clerkErr)
        }
      }

      await supabase.from('admin_users').upsert(
        {
          clerk_id: targetUser.clerk_id,
          email: targetUser.email,
          name: targetUser.full_name,
          role: 'super_admin',
          is_active: true,
          last_login: new Date().toISOString(),
        },
        { onConflict: 'clerk_id' },
      )

      await logAudit({
        actor_id: null,
        actor_role: 'system',
        action: 'BOOTSTRAP_ADMIN',
        target_type: 'user',
        target_id: targetUser.id,
        details: { mode: 'secret', email: bodyEmail },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })

      return res.status(200).json({ success: true, user_id: targetUser.id, email: targetUser.email, role: 'admin' })
    }

    const clerkId = req.headers.authorization?.split(' ')[1]
    if (!clerkId) {
      return res.status(401).json({ error: 'Unauthorized: Missing Clerk ID' })
    }

    const appUser = await syncAndGetUser(clerkId)
    const { count: adminCount, error: adminCountError } = await supabase
      .from('users')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'admin')

    if (adminCountError) {
      console.error('bootstrap-admin count error:', adminCountError)
      return res.status(500).json({ error: 'Failed to verify admin state' })
    }

    const adminsExist = (adminCount || 0) > 0
    const isAlreadyAdmin = appUser.role === 'admin'

    let clerkUser: any = null
    let hasAdminMetadataRole = false
    try {
      clerkUser = await clerkClient.users.getUser(clerkId)
      const metadataRole =
        (clerkUser.publicMetadata?.role as string | undefined) ||
        (clerkUser.unsafeMetadata?.role as string | undefined)
      const normalizedMetadataRole = String(metadataRole || '').toLowerCase()
      hasAdminMetadataRole = ['admin', 'super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'].includes(normalizedMetadataRole)
    } catch (metadataErr) {
      console.error('bootstrap-admin Clerk role probe failed:', metadataErr)
    }

    const expectedBootstrapKey = String(process.env.ADMIN_BOOTSTRAP_KEY || '').trim()
    const providedBootstrapKey = String(req.body?.bootstrap_key || req.headers['x-bootstrap-key'] || '').trim()
    const hasValidBootstrapKey = Boolean(expectedBootstrapKey) && providedBootstrapKey === expectedBootstrapKey

    if (adminsExist && !isAlreadyAdmin && !hasAdminMetadataRole && !hasValidBootstrapKey) {
      return res.status(403).json({
        error: 'Admin bootstrap is locked. Existing admins can promote users, or provide a valid bootstrap key.',
      })
    }

    if (!isAlreadyAdmin) {
      const { error: promoteError } = await supabase
        .from('users')
        .update({ role: 'admin', updated_at: new Date().toISOString() })
        .eq('id', appUser.id)

      if (promoteError) {
        console.error('bootstrap-admin promote error:', promoteError)
        return res.status(500).json({ error: 'Failed to promote user to admin' })
      }
    }

    let clerkMetadataSynced = false
    try {
      if (!clerkUser) {
        clerkUser = await clerkClient.users.getUser(clerkId)
      }
      const nextPublicMetadata = {
        ...(clerkUser.publicMetadata || {}),
        role: 'admin',
      }
      const nextUnsafeMetadata = {
        ...(clerkUser.unsafeMetadata || {}),
        role: 'admin',
      }

      await clerkClient.users.updateUser(clerkId, {
        publicMetadata: nextPublicMetadata,
        unsafeMetadata: nextUnsafeMetadata,
      })
      clerkMetadataSynced = true
    } catch (clerkErr) {
      console.error('bootstrap-admin Clerk metadata sync failed:', clerkErr)
    }

    const { data: adminUser, error: adminUserError } = await supabase
      .from('admin_users')
      .upsert(
        {
          clerk_id: clerkId,
          email: appUser.email,
          name: appUser.full_name,
          role: 'super_admin',
          is_active: true,
          last_login: new Date().toISOString(),
        },
        { onConflict: 'clerk_id' },
      )
      .select('id')
      .single()

    if (adminUserError) {
      console.error('bootstrap-admin admin_users sync failed:', adminUserError)
    } else if (adminUser?.id) {
      await logAdminAction({
        adminId: adminUser.id,
        actionType: 'BOOTSTRAP_ADMIN',
        targetType: 'user',
        targetId: appUser.id,
        newValue: {
          role: 'admin',
          mode: adminsExist ? 'promote' : 'first_admin_bootstrap',
          clerk_metadata_synced: clerkMetadataSynced,
        },
        ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
        userAgent: req.headers['user-agent'],
        notes: 'Admin bootstrap endpoint used',
      })
    }

    return res.status(200).json({
      success: true,
      user_id: appUser.id,
      role: 'admin',
      mode: adminsExist ? 'promotion' : 'first_admin_bootstrap',
      clerk_metadata_synced: clerkMetadataSynced,
    })
  } catch (err: any) {
    console.error('Error in /admin/bootstrap-admin POST:', err)
    return res.status(500).json({ error: err.message || 'Failed to bootstrap admin' })
  }
})

// All routes below this line require admin access
router.use(requireAdmin)

// ─────────────────────────────────────────────
// GET /api/admin/stats
// Platform-wide statistics for the admin overview
// ─────────────────────────────────────────────
router.get('/stats', async (req: any, res: any) => {
  try {
    const pendingKyc = await getPendingKycCount()

    // Count users by role
    const { count: totalBuilders } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'builder')

    const { count: totalContractors } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'contractor')

    const { count: bannedUsers } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', false)

    // Count projects by status
    const { count: totalProjects } = await supabase
      .from('projects')
      .select('*', { count: 'exact', head: true })

    const { count: activeProjects } = await supabase
      .from('projects')
      .select('*', { count: 'exact', head: true })
      .in('status', ['funded', 'in_progress'])

    // Count open disputes
    const { count: openDisputes } = await supabase
      .from('disputes')
      .select('*', { count: 'exact', head: true })
      .in('status', ['open', 'under_review'])

    // Total escrow amount from active projects
    const { data: escrowData } = await supabase
      .from('projects')
      .select('escrow_amount')
      .in('status', ['funded', 'in_progress'])

    const { data: projectStatusRows } = await supabase
      .from('projects')
      .select('status')

    const totalEscrow = escrowData?.reduce((sum, p) => sum + (parseFloat(p.escrow_amount) || 0), 0) || 0

    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
    const { data: monthTransactions } = await supabase
      .from('transactions')
      .select('amount, platform_fee')
      .eq('type', 'milestone_release')
      .eq('status', 'completed')
      .gte('created_at', monthStart)

    const releasedThisMonth = (monthTransactions || []).reduce((sum: number, txn: any) => sum + Number(txn.amount || 0), 0)
    const platformRevenueMTD = (monthTransactions || []).reduce((sum: number, txn: any) => sum + Number(txn.platform_fee || 0), 0)

    const projectStatusBreakdown = {
      open: 0,
      funded: 0,
      in_progress: 0,
      disputed: 0,
      completed: 0,
      cancelled: 0,
    }

    for (const row of projectStatusRows || []) {
      const key = String(row.status || '') as keyof typeof projectStatusBreakdown
      if (key in projectStatusBreakdown) {
        projectStatusBreakdown[key] += 1
      }
    }

    return res.status(200).json({
      totalBuilders: totalBuilders || 0,
      totalContractors: totalContractors || 0,
      totalUsers: (totalBuilders || 0) + (totalContractors || 0),
      bannedUsers: bannedUsers || 0,
      totalProjects: totalProjects || 0,
      activeProjects: activeProjects || 0,
      openDisputes: openDisputes || 0,
      totalEscrow,
      pendingKyc,
      releasedThisMonth,
      platformRevenueMTD,
      projectStatusBreakdown,
    })
  } catch (err) {
    console.error('Error fetching admin stats:', err)
    return res.status(500).json({ error: 'Failed to fetch platform stats' })
  }
})

// ─────────────────────────────────────────────
// GET /api/admin/users
// List all users with optional filters
// Query params: role, status, search, page, limit
// ─────────────────────────────────────────────
router.get('/users', async (req: any, res: any) => {
  try {
    const {
      role = 'all',
      status = 'all',
      kyc = 'all',
      search = '',
      sort = 'newest',
      page = '1',
      limit = '20',
    } = req.query as Record<string, string>

    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20))
    const offset = (pageNum - 1) * limitNum

    let query = supabase
      .from('users')
      .select('id, clerk_id, full_name, email, role, rating, total_reviews, is_active, city, created_at, aadhaar_verified, ban_reason, banned_until, deleted_at', { count: 'exact' })
      .neq('role', 'admin')

    if (role !== 'all') query = query.eq('role', role)

    if (status === 'active') query = query.eq('is_active', true)
    else if (status === 'banned') query = query.eq('is_active', false)
    else if (status === 'unverified') query = query.eq('aadhaar_verified', false)

    if (search) {
      query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,city.ilike.%${search}%`)
    }

    if (kyc === 'verified') query = query.eq('aadhaar_verified', true)
    if (kyc === 'pending') query = query.eq('aadhaar_verified', false)

    if (sort === 'oldest') query = query.order('created_at', { ascending: true })
    else if (sort === 'name_az') query = query.order('full_name', { ascending: true })
    else if (sort === 'highest_rated') query = query.order('rating', { ascending: false })
    else query = query.order('created_at', { ascending: false })

    query = query.range(offset, offset + limitNum - 1)

    const { data, error, count } = await query

    if (error) {
      console.error('Error fetching users:', error)
      return res.status(500).json({ error: 'Failed to fetch users' })
    }

    const users = data || []
    const userIds = users.map((row: any) => row.id)

    const [builderProjectsRes, contractorProjectsRes, kycDocsRes] = userIds.length > 0
      ? await Promise.all([
          supabase.from('projects').select('builder_id').in('builder_id', userIds),
          supabase.from('projects').select('contractor_id').in('contractor_id', userIds),
          supabase.from('kyc_documents').select('user_id, status').in('user_id', userIds),
        ])
      : [
          { data: [] as any[] } as any,
          { data: [] as any[] } as any,
          { data: [] as any[] } as any,
        ]

    const builderCountMap = new Map<string, number>()
    const contractorCountMap = new Map<string, number>()
    const kycStatusMap = new Map<string, { pending: number; verified: number; rejected: number }>()

    for (const row of builderProjectsRes.data || []) {
      const key = String((row as any).builder_id || '')
      if (!key) continue
      builderCountMap.set(key, (builderCountMap.get(key) || 0) + 1)
    }

    for (const row of contractorProjectsRes.data || []) {
      const key = String((row as any).contractor_id || '')
      if (!key) continue
      contractorCountMap.set(key, (contractorCountMap.get(key) || 0) + 1)
    }

    for (const row of kycDocsRes.data || []) {
      const key = String((row as any).user_id || '')
      if (!key) continue
      if (!kycStatusMap.has(key)) {
        kycStatusMap.set(key, { pending: 0, verified: 0, rejected: 0 })
      }
      const bucket = kycStatusMap.get(key)!
      const statusValue = String((row as any).status || '').toLowerCase()
      if (statusValue === 'pending') bucket.pending += 1
      else if (statusValue === 'verified') bucket.verified += 1
      else if (statusValue === 'rejected') bucket.rejected += 1
    }

    const enrichedUsers = users
      .map((row: any) => {
        const docStats = kycStatusMap.get(row.id) || { pending: 0, verified: 0, rejected: 0 }
        const kycBadge = row.aadhaar_verified || (docStats.verified > 0 && docStats.pending === 0 && docStats.rejected === 0)
          ? 'verified'
          : docStats.pending > 0
            ? 'pending'
            : docStats.rejected > 0
              ? 'failed'
              : 'none'

        return {
          ...row,
          builder_project_count: builderCountMap.get(row.id) || 0,
          contractor_project_count: contractorCountMap.get(row.id) || 0,
          verified_docs: docStats.verified,
          kyc_status: kycBadge,
        }
      })
      .filter((row: any) => {
        if (kyc === 'all') return true
        if (kyc === 'verified') return row.kyc_status === 'verified'
        if (kyc === 'pending') return row.kyc_status === 'pending'
        if (kyc === 'failed') return row.kyc_status === 'failed'
        return true
      })

    return res.status(200).json({
      users: enrichedUsers,
      total: count || 0,
      page: pageNum,
      total_pages: Math.ceil((count || 0) / limitNum),
    })
  } catch (err) {
    console.error('Error in /admin/users:', err)
    return res.status(500).json({ error: 'Failed to fetch users' })
  }
})

// ─────────────────────────────────────────────
// PUT /api/admin/users/:id/ban
// Ban a user — sets is_active = false
// ─────────────────────────────────────────────
router.put('/users/:id/ban', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const reason = String(req.body?.reason || '').trim() || 'Suspended by admin'
    const durationRaw = String(req.body?.duration || 'permanent').trim().toLowerCase()

    let bannedUntil: string | null = null
    if (durationRaw.includes('30')) {
      bannedUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    } else if (durationRaw.includes('7')) {
      bannedUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    } else if (durationRaw.includes('3')) {
      bannedUntil = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
    }

    const { data, error } = await supabase
      .from('users')
      .update({
        is_active: false,
        ban_reason: reason,
        banned_until: bannedUntil,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .neq('role', 'admin') // Prevent banning other admins
      .select()

    if (error) {
      console.error('Error banning user:', error)
      return res.status(500).json({ error: 'Failed to ban user' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'User not found or cannot be banned' })
    }

    const bannedUser = data[0]

    await supabase.from('notifications').insert({
      user_id: bannedUser.id,
      title: 'Account Suspended',
      message: 'Your HAQ account has been suspended. Please contact support for details.',
      type: 'system',
      action_url: null,
      is_read: false,
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'BAN_USER',
      target_type: 'user',
      target_id: id,
      details: { reason, duration: durationRaw, banned_until: bannedUntil },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, user: bannedUser })
  } catch (err) {
    console.error('Error in ban user:', err)
    return res.status(500).json({ error: 'Failed to ban user' })
  }
})

// ─────────────────────────────────────────────
// PUT /api/admin/users/:id/unban
// Unban a user — sets is_active = true
// ─────────────────────────────────────────────
router.put('/users/:id/unban', async (req: any, res: any) => {
  try {
    const { id } = req.params

    const { data, error } = await supabase
      .from('users')
      .update({
        is_active: true,
        ban_reason: null,
        banned_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error unbanning user:', error)
      return res.status(500).json({ error: 'Failed to unban user' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'User not found' })
    }

    const unbannedUser = data[0]

    await supabase.from('notifications').insert({
      user_id: unbannedUser.id,
      title: 'Account Restored',
      message: 'Your HAQ account has been restored. You can now access the platform.',
      type: 'system',
      action_url: null,
      is_read: false,
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'UNBAN_USER',
      target_type: 'user',
      target_id: id,
      details: { restored: true },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, user: unbannedUser })
  } catch (err) {
    console.error('Error in unban user:', err)
    return res.status(500).json({ error: 'Failed to unban user' })
  }
})

// ─────────────────────────────────────────────
// GET /api/admin/projects
// List all projects with optional filters
// Query params: status, search, page, limit
// ─────────────────────────────────────────────
router.get('/projects', async (req: any, res: any) => {
  try {
    const {
      status,
      search,
      page = '1',
      limit = '20',
      builder_id,
      contractor_id,
      type,
      city,
      builder_name,
      date_from,
      date_to,
    } = req.query
    const offset = (parseInt(page) - 1) * parseInt(limit)

    let query = supabase
      .from('projects')
      .select(`
        *,
        builder:builder_id (id, full_name, email, role),
        contractor:contractor_id (id, full_name, email, role)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1)

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }

    if (search) {
      query = query.ilike('title', `%${search}%`)
    }

    if (type && type !== 'all') {
      query = query.eq('project_type', type)
    }

    if (city && city !== 'all') {
      query = query.ilike('city', `%${city}%`)
    }

    if (date_from) {
      query = query.gte('created_at', date_from)
    }

    if (date_to) {
      query = query.lte('created_at', `${date_to}T23:59:59`)
    }

    if (builder_id) {
      query = query.eq('builder_id', builder_id)
    }

    if (contractor_id) {
      query = query.eq('contractor_id', contractor_id)
    }

    const { data, error, count } = await query

    if (error) {
      console.error('Error fetching projects:', error)
      return res.status(500).json({ error: 'Failed to fetch projects' })
    }

    let projects = data || []

    if (builder_name) {
      const needle = String(builder_name).toLowerCase()
      projects = projects.filter((row: any) => String(row.builder?.full_name || '').toLowerCase().includes(needle))
    }

    const projectIds = projects.map((row: any) => row.id)
    let milestoneMap = new Map<string, { total: number; paid: number; submitted: number }>()

    if (projectIds.length > 0) {
      const { data: milestones } = await supabase
        .from('milestones')
        .select('project_id, status')
        .in('project_id', projectIds)

      for (const row of milestones || []) {
        const key = String((row as any).project_id)
        if (!milestoneMap.has(key)) {
          milestoneMap.set(key, { total: 0, paid: 0, submitted: 0 })
        }
        const bucket = milestoneMap.get(key)!
        bucket.total += 1
        if ((row as any).status === 'paid') bucket.paid += 1
        if ((row as any).status === 'submitted') bucket.submitted += 1
      }
    }

    const enriched = projects.map((row: any) => {
      const counts = milestoneMap.get(String(row.id)) || { total: 0, paid: 0, submitted: 0 }
      return {
        ...row,
        milestone_counts: counts,
      }
    })

    return res.status(200).json({ projects: enriched, total: builder_name ? enriched.length : count || 0 })
  } catch (err) {
    console.error('Error in /admin/projects:', err)
    return res.status(500).json({ error: 'Failed to fetch projects' })
  }
})

// ─────────────────────────────────────────────
// DELETE /api/admin/projects/:id
// Delete a project and cascade to its milestones
// ─────────────────────────────────────────────
router.delete('/projects/:id', async (req: any, res: any) => {
  try {
    const { id } = req.params

    const { count: txnCount, error: txnCountError } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', id)

    if (txnCountError) {
      return res.status(500).json({ error: 'Failed to validate project transactions' })
    }

    if ((txnCount || 0) > 0) {
      return res.status(400).json({ error: 'Project cannot be deleted because transactions exist' })
    }

    // Delete milestones first (foreign key constraint)
    await supabase.from('milestones').delete().eq('project_id', id)

    // Delete disputes related to this project
    await supabase.from('disputes').delete().eq('project_id', id)

    // Delete transactions related to this project
    await supabase.from('transactions').delete().eq('project_id', id)

    // Delete reviews related to this project
    await supabase.from('reviews').delete().eq('project_id', id)

    // Delete the project itself
    const { data, error } = await supabase
      .from('projects')
      .delete()
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error deleting project:', error)
      return res.status(500).json({ error: 'Failed to delete project' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Project not found' })
    }

    return res.status(200).json({ success: true, message: 'Project deleted successfully' })
  } catch (err) {
    console.error('Error in delete project:', err)
    return res.status(500).json({ error: 'Failed to delete project' })
  }
})

// ─────────────────────────────────────────────
// GET /api/admin/disputes
// List all disputes with optional filters
// Query params: status, page, limit
// ─────────────────────────────────────────────
router.get('/disputes', async (req: any, res: any) => {
  try {
    const { status, page = '1', limit = '20', project_id, user_id } = req.query
    const offset = (parseInt(page) - 1) * parseInt(limit)

    let query = supabase
      .from('disputes')
      .select(`
        id,
        project_id,
        milestone_id,
        raised_by,
        description,
        evidence_urls,
        status,
        resolution_notes,
        resolved_at,
        created_at,
        admin_notes,
        admin_decision,
        project:project_id (id, title, builder_id, contractor_id),
        raised_by_user:raised_by (id, full_name, email, role)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1)

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }

    if (project_id) {
      query = query.eq('project_id', project_id)
    }

    if (user_id) {
      query = query.or(`raised_by.eq.${user_id},against_user.eq.${user_id}`)
    }

    const { data, error, count } = await query

    if (error) {
      console.error('Error fetching disputes:', error)
      return res.status(500).json({ error: 'Failed to fetch disputes' })
    }

    const disputes = data || []
    const projectIds = disputes.map((row: any) => row.project_id).filter(Boolean)
    const userIds = disputes
      .flatMap((row: any) => [row.project?.builder_id, row.project?.contractor_id])
      .filter(Boolean)

    const { data: relatedUsers } = userIds.length > 0
      ? await supabase.from('users').select('id, full_name, email, role').in('id', userIds as string[])
      : { data: [] as any[] }

    const { data: milestones } = projectIds.length > 0
      ? await supabase.from('milestones').select('id, title, amount, status').in('project_id', projectIds as string[])
      : { data: [] as any[] }

    const userMap = new Map((relatedUsers || []).map((row: any) => [row.id, row]))
    const milestoneMap = new Map((milestones || []).map((row: any) => [row.id, row]))

    const enriched = disputes.map((row: any) => {
      const builder = userMap.get(row.project?.builder_id) || null
      const contractor = userMap.get(row.project?.contractor_id) || null
      const milestone = milestoneMap.get(row.milestone_id) || null
      const daysOpen = Math.max(0, Math.floor((Date.now() - new Date(row.created_at).getTime()) / (1000 * 60 * 60 * 24)))

      return {
        ...row,
        builder,
        contractor,
        milestone,
        days_open: daysOpen,
        is_urgent: row.status === 'open' && daysOpen >= 2,
      }
    })

    return res.status(200).json({ disputes: enriched, total: count })
  } catch (err) {
    console.error('Error in /admin/disputes:', err)
    return res.status(500).json({ error: 'Failed to fetch disputes' })
  }
})

// ─────────────────────────────────────────────
// PUT /api/admin/disputes/:id/resolve
// Resolve a dispute with admin notes
// Body: { resolution: 'resolved_builder' | 'resolved_contractor', notes: string }
// ─────────────────────────────────────────────
router.put('/disputes/:id/resolve', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const {
      resolution,
      notes,
      decision,
      resolution_notes,
      contractor_amount,
      builder_amount,
      admin_notes,
    } = req.body || {}

    const normalizedDecision = String(decision || '').trim() as
      | 'release_to_contractor'
      | 'refund_to_builder'
      | 'split'
      | ''

    const legacyResolution = String(resolution || '').trim() as '' | 'resolved_builder' | 'resolved_contractor'
    const finalDecision = normalizedDecision
      || (legacyResolution === 'resolved_contractor' ? 'release_to_contractor' : legacyResolution === 'resolved_builder' ? 'refund_to_builder' : '')

    if (!finalDecision || !['release_to_contractor', 'refund_to_builder', 'split'].includes(finalDecision)) {
      return res.status(400).json({ error: 'Invalid decision. Use release_to_contractor, refund_to_builder, or split' })
    }

    const finalNotes = String(resolution_notes || notes || '').trim()
    if (finalNotes.length < 100) {
      return res.status(400).json({ error: 'resolution_notes must be at least 100 characters' })
    }

    const { data: dispute, error: disputeError } = await supabase
      .from('disputes')
      .select('id, project_id, milestone_id, status')
      .eq('id', id)
      .single()

    if (disputeError || !dispute) {
      return res.status(404).json({ error: 'Dispute not found' })
    }

    const [{ data: project }, { data: milestone }] = await Promise.all([
      supabase
        .from('projects')
        .select('id, title, builder_id, contractor_id, escrow_amount')
        .eq('id', dispute.project_id)
        .single(),
      dispute.milestone_id
        ? supabase
            .from('milestones')
            .select('id, title, amount, status')
            .eq('id', dispute.milestone_id)
            .single()
        : Promise.resolve({ data: null } as any),
    ])

    if (!project) {
      return res.status(404).json({ error: 'Project not found for dispute' })
    }

    const milestoneAmount = Number(milestone?.amount || 0)
    let contractorAmount = Number(contractor_amount || 0)
    let builderAmount = Number(builder_amount || 0)

    if (finalDecision === 'release_to_contractor') {
      contractorAmount = milestoneAmount > 0 ? milestoneAmount : Number(project.escrow_amount || 0)
      builderAmount = 0
    }

    if (finalDecision === 'refund_to_builder') {
      contractorAmount = 0
      builderAmount = milestoneAmount > 0 ? milestoneAmount : Number(project.escrow_amount || 0)
    }

    if (finalDecision === 'split') {
      if (!Number.isFinite(contractorAmount) || !Number.isFinite(builderAmount) || contractorAmount < 0 || builderAmount < 0) {
        return res.status(400).json({ error: 'Split amounts must be valid positive numbers' })
      }
      const expected = milestoneAmount > 0 ? milestoneAmount : contractorAmount + builderAmount
      if (Math.abs((contractorAmount + builderAmount) - expected) > 1) {
        return res.status(400).json({ error: 'contractor_amount + builder_amount must match milestone amount' })
      }
    }

    const resolvedStatus = finalDecision === 'refund_to_builder'
      ? 'resolved_builder'
      : finalDecision === 'release_to_contractor'
        ? 'resolved_contractor'
        : contractorAmount >= builderAmount
          ? 'resolved_contractor'
          : 'resolved_builder'

    const resolvedAt = new Date().toISOString()
    const { data, error } = await supabase
      .from('disputes')
      .update({
        status: resolvedStatus,
        resolution_notes: finalNotes,
        admin_notes: String(admin_notes || '').trim() || null,
        admin_decision: finalDecision,
        resolved_at: resolvedAt,
      })
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error resolving dispute:', error)
      return res.status(500).json({ error: 'Failed to resolve dispute' })
    }

    if (!data || data.length === 0) {
      return res.status(500).json({ error: 'Dispute resolution update failed' })
    }

    if (finalDecision === 'release_to_contractor' || finalDecision === 'split') {
      if (milestone?.id) {
        await supabase
          .from('milestones')
          .update({
            status: 'paid',
            approved_at: resolvedAt,
            paid_at: resolvedAt,
          })
          .eq('id', milestone.id)
      }

      if (project.contractor_id && contractorAmount > 0) {
        await supabase.from('transactions').insert({
          project_id: project.id,
          milestone_id: milestone?.id || null,
          from_user_id: project.builder_id,
          to_user_id: project.contractor_id,
          amount: contractorAmount,
          platform_fee: 0,
          net_amount: contractorAmount,
          tds_amount: 0,
          type: 'milestone_release',
          status: 'completed',
        })

        await supabase.from('notifications').insert({
          user_id: project.contractor_id,
          title: 'Dispute Resolved: Payment Released',
          message: `Dispute #${id.slice(0, 8)} has been resolved. ${formatCompactInr(contractorAmount)} has been released.`,
          type: 'dispute',
          action_url: `/contractor/disputes/${id}`,
          is_read: false,
        })
      }
    }

    if (finalDecision === 'refund_to_builder' || finalDecision === 'split') {
      if (milestone?.id && finalDecision === 'refund_to_builder') {
        await supabase
          .from('milestones')
          .update({
            status: 'pending',
            submitted_at: null,
          })
          .eq('id', milestone.id)
      }

      if (builderAmount > 0) {
        await supabase.from('transactions').insert({
          project_id: project.id,
          milestone_id: milestone?.id || null,
          from_user_id: project.contractor_id,
          to_user_id: project.builder_id,
          amount: builderAmount,
          platform_fee: 0,
          net_amount: builderAmount,
          tds_amount: 0,
          type: 'refund',
          status: 'completed',
        })
      }

      await supabase.from('notifications').insert({
        user_id: project.builder_id,
        title: 'Dispute Resolved',
        message: `Dispute #${id.slice(0, 8)} has been resolved. ${finalDecision === 'refund_to_builder' ? 'Milestone was rejected and reset.' : 'A split decision was applied.'}`,
        type: 'dispute',
        action_url: `/builder/disputes/${id}`,
        is_read: false,
      })
    }

    if (project.builder_id && finalDecision !== 'refund_to_builder') {
      await supabase.from('notifications').insert({
        user_id: project.builder_id,
        title: 'Dispute Resolved',
        message: `Dispute #${id.slice(0, 8)} resolved. ${finalNotes.slice(0, 160)}`,
        type: 'dispute',
        action_url: `/builder/disputes/${id}`,
        is_read: false,
      })
    }

    if (project.contractor_id && finalDecision !== 'release_to_contractor') {
      await supabase.from('notifications').insert({
        user_id: project.contractor_id,
        title: 'Dispute Resolved',
        message: `Dispute #${id.slice(0, 8)} resolved. ${finalNotes.slice(0, 160)}`,
        type: 'dispute',
        action_url: `/contractor/disputes/${id}`,
        is_read: false,
      })
    }

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'RESOLVE_DISPUTE',
      target_type: 'dispute',
      target_id: id,
      details: {
        decision: finalDecision,
        status: resolvedStatus,
        contractor_amount: contractorAmount,
        builder_amount: builderAmount,
      },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, dispute: data[0], decision: finalDecision })
  } catch (err) {
    console.error('Error in resolve dispute:', err)
    return res.status(500).json({ error: 'Failed to resolve dispute' })
  }
})

// ─────────────────────────────────────────────
// OVERVIEW ROUTES
// ─────────────────────────────────────────────
router.get('/overview/stats', async (req: any, res: any) => {
  try {
    const pendingKyc = await getPendingKycCount()

    const [{ count: totalUsers }, { count: totalProjects }, { count: openDisputes }] = await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase.from('projects').select('id', { count: 'exact', head: true }),
      supabase.from('disputes').select('id', { count: 'exact', head: true }).in('status', ['open', 'under_review', 'escalated']),
    ])

    return res.status(200).json({
      total_users: totalUsers || 0,
      total_projects: totalProjects || 0,
      open_disputes: openDisputes || 0,
      pending_kyc: pendingKyc,
    })
  } catch (err) {
    console.error('Error in /admin/overview/stats GET:', err)
    return res.status(500).json({ error: 'Failed to fetch overview stats' })
  }
})
router.get('/overview/activity-feed', async (req: any, res: any) => {
  try {
    const { data, error } = await supabase
      .from('audit_log')
      .select(`
        id,
        action_type,
        target_type,
        target_id,
        created_at,
        admin_users:admin_id (name, role)
      `)
      .order('created_at', { ascending: false })
      .limit(30)

    if (error) {
      console.error('Overview activity feed error:', error)
      return res.status(500).json({ error: 'Failed to fetch activity feed' })
    }

    const feed = (data || []).map((row: any) => ({
      id: row.id,
      action: row.action_type,
      resource_type: row.target_type,
      resource_id: row.target_id,
      actor_name: row.admin_users?.name || 'Admin',
      actor_role: row.admin_users?.role || 'admin',
      created_at: row.created_at,
    }))

    return res.status(200).json({ feed })
  } catch (err) {
    console.error('Error in /admin/overview/activity-feed GET:', err)
    return res.status(500).json({ error: 'Failed to fetch activity feed' })
  }
})
router.get('/overview/action-queue', async (req: any, res: any) => {
  try {
    const pendingKyc = await getPendingKycCount()

    const [
      { count: escalatedDisputes },
      { count: staleProjects },
      { count: frozenTxns },
    ] = await Promise.all([
      supabase.from('disputes').select('id', { count: 'exact', head: true }).eq('status', 'escalated'),
      supabase.from('projects').select('id', { count: 'exact', head: true }).in('status', ['open', 'funded']),
      supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('status', 'failed'),
    ])

    return res.status(200).json({
      urgent: [
        { key: 'escalated_disputes', count: escalatedDisputes || 0 },
        { key: 'pending_kyc', count: pendingKyc },
      ],
      normal: [
        { key: 'stale_projects', count: staleProjects || 0 },
        { key: 'frozen_transactions', count: frozenTxns || 0 },
      ],
    })
  } catch (err) {
    console.error('Error in /admin/overview/action-queue GET:', err)
    return res.status(500).json({ error: 'Failed to fetch action queue' })
  }
})

// ─────────────────────────────────────────────
// USER & KYC ROUTES
// ─────────────────────────────────────────────
router.get('/users/:id/full', async (req: any, res: any) => {
  try {
    const { id } = req.params

    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .single()

    if (userError || !userData) {
      return res.status(404).json({ error: 'User not found' })
    }

    const projectKey = userData.role === 'builder' ? 'builder_id' : 'contractor_id'
    const { data: userProjects, count: totalProjects } = await supabase
      .from('projects')
      .select('id, status, escrow_amount', { count: 'exact' })
      .eq(projectKey, id)

    const activeProjects = (userProjects || []).filter((p: any) => ['funded', 'in_progress'].includes(p.status)).length
    const totalEscrowVolume = (userProjects || []).reduce((sum: number, p: any) => sum + Number(p.escrow_amount || 0), 0)

    const projectIds = (userProjects || []).map((p: any) => p.id)
    let openDisputes = 0
    if (projectIds.length > 0) {
      const { count } = await supabase
        .from('disputes')
        .select('id', { count: 'exact', head: true })
        .in('project_id', projectIds)
        .in('status', ['open', 'under_review', 'escalated'])
      openDisputes = count || 0
    }

    let kycLatest: any = null
    let kycStatus = 'none'

    const { data: kycSubmission, error: kycSubmissionError } = await supabase
      .from('kyc_submissions')
      .select('*')
      .eq('user_id', id)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!kycSubmissionError && kycSubmission) {
      kycLatest = kycSubmission
      kycStatus = kycSubmission.status || 'none'
    } else if (kycSubmissionError && !isMissingRelationError(kycSubmissionError)) {
      console.error('User full profile KYC submission lookup error:', kycSubmissionError)
    }

    if (!kycLatest) {
      const { data: kycDocs, error: kycDocsError } = await supabase
        .from('kyc_documents')
        .select('id, document_type, file_url, status, rejection_reason, created_at')
        .eq('user_id', id)
        .order('created_at', { ascending: false })

      if (!kycDocsError && (kycDocs || []).length > 0) {
        const latestByType = new Map<string, any>()
        for (const doc of kycDocs || []) {
          if (!latestByType.has(doc.document_type)) {
            latestByType.set(doc.document_type, doc)
          }
        }

        const docs = Array.from(latestByType.values())
        const statuses = docs.map((doc: any) => String(doc.status || '').toLowerCase())

        if (statuses.some((status) => status === 'pending')) kycStatus = 'pending'
        else if (statuses.some((status) => status === 'rejected')) kycStatus = 'rejected'
        else if (statuses.length > 0 && statuses.every((status) => status === 'verified')) kycStatus = 'approved'

        kycLatest = {
          source: 'kyc_documents',
          documents: docs,
        }
      } else if (kycDocsError && !isMissingRelationError(kycDocsError)) {
        console.error('User full profile KYC documents lookup error:', kycDocsError)
      }
    }

    const mapped = {
      id: userData.id,
      clerk_id: userData.clerk_id,
      full_name: userData.full_name,
      email: userData.email,
      role: userData.role,
      phone: userData.phone || '',
      city: userData.city || '',
      state: '',
      address: '',
      rating: Number(userData.rating || 0),
      total_reviews: Number(userData.total_reviews || 0),
      is_active: Boolean(userData.is_active),
      created_at: userData.created_at,
      kyc_status: kycStatus,
      kyc_data: kycLatest || null,
      metrics: {
        total_projects: totalProjects || 0,
        active_projects: activeProjects,
        total_escrow_volume: totalEscrowVolume,
        open_disputes: openDisputes,
      },
    }

    return res.status(200).json({ user: mapped })
  } catch (err) {
    console.error('Error in /admin/users/:id/full GET:', err)
    return res.status(500).json({ error: 'Failed to load user profile' })
  }
})
router.put('/users/:id/kyc', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const status = String(req.body?.status || '').toLowerCase()
    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Use approved/rejected/pending' })
    }

    const reviewedAt = new Date().toISOString()

    const { data: submissionUpdates, error: submissionError } = await supabase
      .from('kyc_submissions')
      .update({
        status,
        reviewed_by: req.adminUser?.id || null,
        reviewed_at: reviewedAt,
      })
      .eq('user_id', id)
      .select('id, status')

    if (submissionError && !isMissingRelationError(submissionError)) {
      console.error('User KYC submission update error:', submissionError)
      return res.status(500).json({ error: 'Failed to update KYC status' })
    }

    let updates = submissionUpdates || []

    if (updates.length === 0) {
      const mappedDocStatus = status === 'approved' ? 'verified' : status
      const docUpdatePayload: Record<string, unknown> = {
        status: mappedDocStatus,
      }

      if (mappedDocStatus === 'verified' || mappedDocStatus === 'rejected') {
        docUpdatePayload.verified_by = req.adminUser?.app_user_id || null
        docUpdatePayload.verified_at = reviewedAt
      }

      if (mappedDocStatus === 'pending') {
        docUpdatePayload.verified_by = null
        docUpdatePayload.verified_at = null
      }

      const { data: docUpdates, error: docsError } = await supabase
        .from('kyc_documents')
        .update(docUpdatePayload)
        .eq('user_id', id)
        .select('id, status')

      if (docsError) {
        if (isMissingRelationError(docsError)) {
          return res.status(404).json({ error: 'No KYC records found for user' })
        }
        console.error('User KYC documents update error:', docsError)
        return res.status(500).json({ error: 'Failed to update KYC status' })
      }

      updates = docUpdates || []
    }

    if (updates.length === 0) {
      return res.status(404).json({ error: 'No KYC records found for user' })
    }

    await supabase
      .from('users')
      .update({ aadhaar_verified: status === 'approved' })
      .eq('id', id)

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'UPDATE_USER_KYC_STATUS',
      targetType: 'kyc',
      targetId: id,
      newValue: { status },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin updated user KYC status',
    })

    return res.status(200).json({ success: true, updates })
  } catch (err) {
    console.error('Error in /admin/users/:id/kyc PUT:', err)
    return res.status(500).json({ error: 'Failed to update KYC status' })
  }
})
router.put('/users/:id/suspend', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const suspend = req.body?.suspend !== false

    const { data, error } = await supabase
      .from('users')
      .update({ is_active: !suspend })
      .eq('id', id)
      .select('id, is_active')

    if (error) {
      console.error('User suspend error:', error)
      return res.status(500).json({ error: 'Failed to update user suspension' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'User not found' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: suspend ? 'SUSPEND_USER' : 'UNSUSPEND_USER',
      targetType: 'user',
      targetId: id,
      newValue: { is_active: !suspend },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin changed user suspension state',
    })

    return res.status(200).json({ success: true, user: data[0] })
  } catch (err) {
    console.error('Error in /admin/users/:id/suspend PUT:', err)
    return res.status(500).json({ error: 'Failed to update user suspension' })
  }
})
router.put('/users/:id/role', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const role = String(req.body?.role || '').toLowerCase()
    if (!['builder', 'contractor', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' })
    }

    const { data, error } = await supabase
      .from('users')
      .update({ role })
      .eq('id', id)
      .select('id, role')

    if (error) {
      console.error('User role update error:', error)
      return res.status(500).json({ error: 'Failed to update user role' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'User not found' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'UPDATE_USER_ROLE',
      targetType: 'user',
      targetId: id,
      newValue: { role },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin changed user role',
    })

    return res.status(200).json({ success: true, user: data[0] })
  } catch (err) {
    console.error('Error in /admin/users/:id/role PUT:', err)
    return res.status(500).json({ error: 'Failed to update user role' })
  }
})

router.get('/kyc/queue', async (req: any, res: any) => {
  try {
    const status = String(req.query.status || 'pending').toLowerCase()

    let submissionsQuery = supabase
      .from('kyc_submissions')
      .select(`
        id,
        user_id,
        aadhaar_doc_url,
        pan_doc_url,
        gst_doc_url,
        bank_doc_url,
        status,
        rejection_reasons,
        submitted_at,
        user:user_id (id, full_name, role)
      `)
      .order('submitted_at', { ascending: false })
      .limit(200)

    if (status !== 'all') {
      submissionsQuery = submissionsQuery.eq('status', status)
    }

    const { data: submissionsData, error: submissionsError } = await submissionsQuery

    if (submissionsError && !isMissingRelationError(submissionsError)) {
      console.error('KYC queue submissions fetch error:', submissionsError)
      return res.status(500).json({ error: 'Failed to fetch KYC queue' })
    }

    const submissionsQueue = (submissionsData || []).map((row: any) => ({
      id: row.id,
      user_id: row.user_id,
      user_name: row.user?.full_name || 'Unknown User',
      user_role: row.user?.role || 'user',
      aadhaar_url: row.aadhaar_doc_url,
      pan_url: row.pan_doc_url,
      gst_url: row.gst_doc_url,
      bank_url: row.bank_doc_url,
      status: row.status,
      rejection_reasons: row.rejection_reasons || [],
      submitted_at: row.submitted_at,
    }))

    const docStatus = status === 'approved' ? 'verified' : status

    let docsQuery = supabase
      .from('kyc_documents')
      .select(`
        id,
        user_id,
        document_type,
        file_url,
        status,
        rejection_reason,
        created_at,
        user:user_id (id, full_name, role)
      `)
      .order('created_at', { ascending: false })
      .limit(1000)

    if (docStatus !== 'all') {
      docsQuery = docsQuery.eq('status', docStatus)
    }

    const { data: docsData, error: docsError } = await docsQuery
    if (docsError) {
      if (isMissingRelationError(docsError)) {
        const queue = [...submissionsQueue].sort(
          (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime(),
        )
        return res.status(200).json({ queue })
      }
      console.error('KYC queue documents fetch error:', docsError)
      return res.status(500).json({ error: 'Failed to fetch KYC queue' })
    }

    const grouped = new Map<string, any>()

    for (const row of docsData || []) {
      const userId = row.user_id
      if (!userId) continue

      const linkedUser = Array.isArray(row.user) ? row.user[0] : row.user

      if (!grouped.has(userId)) {
        grouped.set(userId, {
          id: row.id,
          user_id: userId,
          user_name: linkedUser?.full_name || 'Unknown User',
          user_role: linkedUser?.role || 'user',
          aadhaar_url: null,
          pan_url: null,
          gst_url: null,
          bank_url: null,
          statuses: [] as string[],
          rejection_reasons: [] as string[],
          submitted_at: row.created_at,
        })
      }

      const entry = grouped.get(userId)
      entry.statuses.push(String(row.status || '').toLowerCase())
      if (row.rejection_reason) entry.rejection_reasons.push(row.rejection_reason)

      if (row.document_type === 'aadhaar' && !entry.aadhaar_url) entry.aadhaar_url = row.file_url
      if (row.document_type === 'pan' && !entry.pan_url) entry.pan_url = row.file_url
      if (row.document_type === 'gst' && !entry.gst_url) entry.gst_url = row.file_url

      if (new Date(row.created_at).getTime() > new Date(entry.submitted_at).getTime()) {
        entry.submitted_at = row.created_at
      }
    }

    const docsQueue = Array.from(grouped.values())
      .map((entry) => {
        const statuses: string[] = entry.statuses || []
        let derivedStatus: 'pending' | 'approved' | 'rejected' = 'pending'

        if (statuses.some((s) => s === 'pending')) derivedStatus = 'pending'
        else if (statuses.some((s) => s === 'rejected')) derivedStatus = 'rejected'
        else if (statuses.length > 0 && statuses.every((s) => s === 'verified')) derivedStatus = 'approved'

        return {
          id: entry.id,
          user_id: entry.user_id,
          user_name: entry.user_name,
          user_role: entry.user_role,
          aadhaar_url: entry.aadhaar_url,
          pan_url: entry.pan_url,
          gst_url: entry.gst_url,
          bank_url: entry.bank_url,
          status: derivedStatus,
          rejection_reasons: Array.from(new Set(entry.rejection_reasons || [])),
          submitted_at: entry.submitted_at,
        }
      })
      .filter((entry) => status === 'all' || entry.status === status)

    const byUserId = new Map<string, any>()

    for (const row of submissionsQueue) {
      byUserId.set(row.user_id, { ...row })
    }

    for (const row of docsQueue) {
      const existing = byUserId.get(row.user_id)
      if (!existing) {
        byUserId.set(row.user_id, { ...row })
        continue
      }

      const existingTs = new Date(existing.submitted_at).getTime()
      const incomingTs = new Date(row.submitted_at).getTime()

      byUserId.set(row.user_id, {
        ...existing,
        aadhaar_url: existing.aadhaar_url || row.aadhaar_url,
        pan_url: existing.pan_url || row.pan_url,
        gst_url: existing.gst_url || row.gst_url,
        bank_url: existing.bank_url || row.bank_url,
        rejection_reasons: Array.from(new Set([...(existing.rejection_reasons || []), ...(row.rejection_reasons || [])])),
        submitted_at: incomingTs > existingTs ? row.submitted_at : existing.submitted_at,
        status:
          existing.status === 'pending' || row.status === 'pending'
            ? 'pending'
            : existing.status === 'rejected' || row.status === 'rejected'
              ? 'rejected'
              : 'approved',
      })
    }

    const mergedQueue = Array.from(byUserId.values()).sort(
      (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime(),
    )

    return res.status(200).json({ queue: mergedQueue })
  } catch (err) {
    console.error('Error in /admin/kyc/queue GET:', err)
    return res.status(500).json({ error: 'Failed to fetch KYC queue' })
  }
})
router.put('/kyc/:userId/approve', async (req: any, res: any) => {
  try {
    const { userId } = req.params
    const reviewedAt = new Date().toISOString()

    const { data: submissionUpdates, error: submissionError } = await supabase
      .from('kyc_submissions')
      .update({
        status: 'approved',
        rejection_reasons: null,
        reviewed_by: req.adminUser?.id || null,
        reviewed_at: reviewedAt,
      })
      .eq('user_id', userId)
      .eq('status', 'pending')
      .select('id, user_id, status')

    if (submissionError && !isMissingRelationError(submissionError)) {
      console.error('KYC approve submission error:', submissionError)
      return res.status(500).json({ error: 'Failed to approve KYC' })
    }

    let updates = submissionUpdates || []

    if (updates.length === 0) {
      const { data: docUpdates, error: docsError } = await supabase
        .from('kyc_documents')
        .update({
          status: 'verified',
          rejection_reason: null,
          verified_by: req.adminUser?.app_user_id || null,
          verified_at: reviewedAt,
        })
        .eq('user_id', userId)
        .eq('status', 'pending')
        .select('id, user_id, status')

      if (docsError) {
        if (isMissingRelationError(docsError)) {
          return res.status(404).json({ error: 'No pending KYC found for user' })
        }
        console.error('KYC approve document error:', docsError)
        return res.status(500).json({ error: 'Failed to approve KYC' })
      }

      updates = docUpdates || []
    }

    if (updates.length === 0) {
      return res.status(404).json({ error: 'No pending KYC found for user' })
    }

    await supabase
      .from('users')
      .update({ aadhaar_verified: true })
      .eq('id', userId)

    await supabase.from('notifications').insert({
      user_id: userId,
      title: 'KYC Verified ',
      message: 'Your KYC verification has been approved. You now have full account access.',
      type: 'system',
      action_url: null,
      is_read: false,
    })

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'APPROVE_KYC',
      targetType: 'kyc',
      targetId: userId,
      newValue: { status: 'approved', reviewed_at: reviewedAt },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'KYC approved by admin',
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'VERIFY_KYC_USER',
      target_type: 'kyc',
      target_id: userId,
      details: { status: 'approved' },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, user_id: userId, status: 'approved', updates })
  } catch (err) {
    console.error('Error in /admin/kyc/:userId/approve PUT:', err)
    return res.status(500).json({ error: 'Failed to approve KYC' })
  }
})
router.put('/kyc/:userId/reject', async (req: any, res: any) => {
  try {
    const { userId } = req.params
    const reason = String(req.body?.reason || '').trim()
    if (!reason) {
      return res.status(400).json({ error: 'Rejection reason is required' })
    }

    const reviewedAt = new Date().toISOString()
    const { data: submissionUpdates, error: submissionError } = await supabase
      .from('kyc_submissions')
      .update({
        status: 'rejected',
        rejection_reasons: [reason],
        reviewed_by: req.adminUser?.id || null,
        reviewed_at: reviewedAt,
      })
      .eq('user_id', userId)
      .eq('status', 'pending')
      .select('id, user_id, status')

    if (submissionError && !isMissingRelationError(submissionError)) {
      console.error('KYC reject submission error:', submissionError)
      return res.status(500).json({ error: 'Failed to reject KYC' })
    }

    let updates = submissionUpdates || []

    if (updates.length === 0) {
      const { data: docUpdates, error: docsError } = await supabase
        .from('kyc_documents')
        .update({
          status: 'rejected',
          rejection_reason: reason,
          verified_by: req.adminUser?.app_user_id || null,
          verified_at: reviewedAt,
        })
        .eq('user_id', userId)
        .eq('status', 'pending')
        .select('id, user_id, status')

      if (docsError) {
        if (isMissingRelationError(docsError)) {
          return res.status(404).json({ error: 'No pending KYC found for user' })
        }
        console.error('KYC reject document error:', docsError)
        return res.status(500).json({ error: 'Failed to reject KYC' })
      }

      updates = docUpdates || []
    }

    if (updates.length === 0) {
      return res.status(404).json({ error: 'No pending KYC found for user' })
    }

    await supabase
      .from('users')
      .update({ aadhaar_verified: false })
      .eq('id', userId)

    await supabase.from('notifications').insert({
      user_id: userId,
      title: 'KYC Verification Failed',
      message: `Your KYC verification could not be approved. Reason: ${reason}`,
      type: 'system',
      action_url: null,
      is_read: false,
    })

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'REJECT_KYC',
      targetType: 'kyc',
      targetId: userId,
      newValue: { status: 'rejected', reason, reviewed_at: reviewedAt },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'KYC rejected by admin',
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'REJECT_KYC_USER',
      target_type: 'kyc',
      target_id: userId,
      details: { status: 'rejected', reason },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, user_id: userId, status: 'rejected', updates })
  } catch (err) {
    console.error('Error in /admin/kyc/:userId/reject PUT:', err)
    return res.status(500).json({ error: 'Failed to reject KYC' })
  }
})

// ─────────────────────────────────────────────
// PROJECT ROUTES
// ─────────────────────────────────────────────
router.get('/projects/:id/full', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { data, error } = await supabase
      .from('projects')
      .select(`
        id,
        title,
        description,
        city,
        project_type,
        total_amount,
        escrow_amount,
        status,
        created_at,
        end_date,
        builder:builder_id (id, full_name, email, phone),
        contractor:contractor_id (id, full_name, email, phone)
      `)
      .eq('id', id)
      .single()

    if (error || !data) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const [milestonesRes, transactionsRes, disputesRes] = await Promise.all([
      supabase
        .from('milestones')
        .select('id, title, description, amount, sequence_order, deadline, status, submitted_at, approved_at, paid_at, rejection_reason')
        .eq('project_id', id)
        .order('sequence_order', { ascending: true }),
      supabase
        .from('transactions')
        .select(`
          id,
          amount,
          net_amount,
          platform_fee,
          tds_amount,
          type,
          status,
          milestone_id,
          created_at,
          from_user:from_user_id(id, full_name),
          to_user:to_user_id(id, full_name)
        `)
        .eq('project_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('disputes')
        .select('id, status, description, created_at, resolved_at, resolution_notes')
        .eq('project_id', id)
        .order('created_at', { ascending: false }),
    ])

    const project = {
      id: data.id,
      title: data.title,
      description: data.description || '',
      address: '',
      city: data.city || '',
      state: '',
      project_type: data.project_type,
      total_amount: Number(data.total_amount || 0),
      escrow_amount: Number(data.escrow_amount || 0),
      status: data.status,
      created_at: data.created_at,
      completion_date: data.end_date,
      builder: data.builder,
      contractor: data.contractor,
      milestones: milestonesRes.data || [],
      transactions: transactionsRes.data || [],
      disputes: disputesRes.data || [],
    }

    return res.status(200).json({ project })
  } catch (err) {
    console.error('Error in /admin/projects/:id/full GET:', err)
    return res.status(500).json({ error: 'Failed to load project details' })
  }
})
router.put('/projects/:id/freeze', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { data, error } = await supabase
      .from('projects')
      .update({ status: 'disputed' })
      .eq('id', id)
      .select('id, status')

    if (error) {
      console.error('Project freeze error:', error)
      return res.status(500).json({ error: 'Failed to freeze project' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Project not found' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'FREEZE_PROJECT',
      targetType: 'project',
      targetId: id,
      newValue: { status: 'disputed' },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin froze project (mapped to disputed status)',
    })

    return res.status(200).json({ success: true, project: data[0] })
  } catch (err) {
    console.error('Error in /admin/projects/:id/freeze PUT:', err)
    return res.status(500).json({ error: 'Failed to freeze project' })
  }
})
router.post('/projects/:id/force-release', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const amountInput = Number(req.body?.amount)

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, builder_id, contractor_id, escrow_amount')
      .eq('id', id)
      .single()

    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    if (!project.contractor_id) {
      return res.status(400).json({ error: 'No contractor assigned to this project' })
    }

    const currentEscrow = Number(project.escrow_amount || 0)
    const releaseAmount = Number.isFinite(amountInput) && amountInput > 0 ? Math.min(amountInput, currentEscrow) : currentEscrow
    if (releaseAmount <= 0) {
      return res.status(400).json({ error: 'No escrow amount available to release' })
    }

    const { error: txnError } = await supabase
      .from('transactions')
      .insert({
        project_id: id,
        from_user_id: project.builder_id,
        to_user_id: project.contractor_id,
        amount: releaseAmount,
        platform_fee: 0,
        net_amount: releaseAmount,
        type: 'milestone_release',
        status: 'completed',
      })

    if (txnError) {
      console.error('Force release transaction error:', txnError)
      return res.status(500).json({ error: 'Failed to create release transaction' })
    }

    const nextEscrow = Math.max(0, currentEscrow - releaseAmount)
    await supabase
      .from('projects')
      .update({ escrow_amount: nextEscrow })
      .eq('id', id)

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'FORCE_RELEASE_ESCROW',
      targetType: 'project',
      targetId: id,
      newValue: { amount: releaseAmount, escrow_after: nextEscrow },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin force-released project escrow',
    })

    return res.status(200).json({ success: true, amount: releaseAmount, escrow_after: nextEscrow })
  } catch (err) {
    console.error('Error in /admin/projects/:id/force-release POST:', err)
    return res.status(500).json({ error: 'Failed to force release escrow' })
  }
})
router.post('/projects/:id/force-refund', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const amountInput = Number(req.body?.amount)

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, builder_id, contractor_id, escrow_amount')
      .eq('id', id)
      .single()

    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const currentEscrow = Number(project.escrow_amount || 0)
    const refundAmount = Number.isFinite(amountInput) && amountInput > 0 ? Math.min(amountInput, currentEscrow) : currentEscrow
    if (refundAmount <= 0) {
      return res.status(400).json({ error: 'No escrow amount available to refund' })
    }

    const { error: txnError } = await supabase
      .from('transactions')
      .insert({
        project_id: id,
        from_user_id: project.contractor_id,
        to_user_id: project.builder_id,
        amount: refundAmount,
        platform_fee: 0,
        net_amount: refundAmount,
        type: 'refund',
        status: 'completed',
      })

    if (txnError) {
      console.error('Force refund transaction error:', txnError)
      return res.status(500).json({ error: 'Failed to create refund transaction' })
    }

    const nextEscrow = Math.max(0, currentEscrow - refundAmount)
    await supabase
      .from('projects')
      .update({ escrow_amount: nextEscrow })
      .eq('id', id)

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'FORCE_REFUND_ESCROW',
      targetType: 'project',
      targetId: id,
      newValue: { amount: refundAmount, escrow_after: nextEscrow },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin force-refunded project escrow',
    })

    return res.status(200).json({ success: true, amount: refundAmount, escrow_after: nextEscrow })
  } catch (err) {
    console.error('Error in /admin/projects/:id/force-refund POST:', err)
    return res.status(500).json({ error: 'Failed to force refund escrow' })
  }
})
router.put('/milestones/:id/force-approve', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { data, error } = await supabase
      .from('milestones')
      .update({
        status: 'approved',
        approved_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('id, project_id, status, approved_at')

    if (error) {
      console.error('Milestone force approve error:', error)
      return res.status(500).json({ error: 'Failed to force approve milestone' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Milestone not found' })
    }

    const milestone = data[0]
    if (!milestone) {
      return res.status(404).json({ error: 'Milestone not found' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'FORCE_APPROVE_MILESTONE',
      targetType: 'project',
      targetId: milestone.project_id,
      newValue: { milestone_id: id, status: 'approved' },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin force-approved milestone',
    })

    return res.status(200).json({ success: true, milestone })
  } catch (err) {
    console.error('Error in /admin/milestones/:id/force-approve PUT:', err)
    return res.status(500).json({ error: 'Failed to force approve milestone' })
  }
})
router.put('/milestones/:id/extend-deadline', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const newDeadline = req.body?.new_deadline
    if (!newDeadline) {
      return res.status(400).json({ error: 'new_deadline is required' })
    }

    const { data, error } = await supabase
      .from('milestones')
      .update({ deadline: newDeadline })
      .eq('id', id)
      .select('id, project_id, deadline')

    if (error) {
      console.error('Milestone extend deadline error:', error)
      return res.status(500).json({ error: 'Failed to extend milestone deadline' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Milestone not found' })
    }

    const milestone = data[0]
    if (!milestone) {
      return res.status(404).json({ error: 'Milestone not found' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'EXTEND_MILESTONE_DEADLINE',
      targetType: 'project',
      targetId: milestone.project_id,
      newValue: { milestone_id: id, new_deadline: newDeadline },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin extended milestone deadline',
    })

    return res.status(200).json({ success: true, milestone })
  } catch (err) {
    console.error('Error in /admin/milestones/:id/extend-deadline PUT:', err)
    return res.status(500).json({ error: 'Failed to extend milestone deadline' })
  }
})

// ─────────────────────────────────────────────
// ESCROW & TRANSACTIONS ROUTES
// ─────────────────────────────────────────────
router.get('/escrow', async (req: any, res: any) => {
  try {
    const { status = 'all', user_id, project_id, limit = '300' } = req.query
    const parsedLimit = Number.parseInt(String(limit), 10)
    const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 500) : 300

    let query = supabase
      .from('transactions')
      .select(`
        id,
        project_id,
        from_user_id,
        to_user_id,
        amount,
        type,
        status,
        created_at,
        project:project_id (id, title),
        builder:from_user_id (id, full_name),
        contractor:to_user_id (id, full_name)
      `)
      .order('created_at', { ascending: false })
      .limit(safeLimit)

    if (project_id) {
      query = query.eq('project_id', project_id)
    }

    if (user_id) {
      query = query.or(`from_user_id.eq.${user_id},to_user_id.eq.${user_id}`)
    }

    const { data, error } = await query

    if (error) {
      console.error('Escrow fetch error:', error)
      return res.status(500).json({ error: 'Failed to fetch escrow data' })
    }

    const mapped = (data || []).map((row: any) => {
      const mappedStatus = row.status === 'failed'
        ? 'frozen'
        : row.type === 'refund'
          ? 'refunded'
          : row.type === 'milestone_release' && row.status === 'completed'
            ? 'released'
            : 'held'

      const mappedType = row.type === 'escrow_deposit'
        ? 'milestone_fund'
        : row.type === 'milestone_release'
          ? 'milestone_release'
          : row.type === 'refund'
            ? 'dispute_refund'
            : 'admin_override'

      return {
        id: row.id,
        project_id: row.project_id,
        project_title: row.project?.title || 'Unknown Project',
        builder_id: row.from_user_id || 'unknown-builder',
        builder_name: row.builder?.full_name || 'Builder',
        contractor_id: row.to_user_id || 'unknown-contractor',
        contractor_name: row.contractor?.full_name || 'Contractor',
        amount: Number(row.amount || 0),
        status: mappedStatus,
        type: mappedType,
        created_at: row.created_at,
      }
    })

    const filtered = status === 'all'
      ? mapped
      : status === 'admin_override'
        ? mapped.filter((tx: any) => tx.type === 'admin_override')
        : mapped.filter((tx: any) => tx.status === status)

    const now = Date.now()
    const days30 = 30 * 24 * 60 * 60 * 1000
    const stats = {
      total_locked: mapped
        .filter((tx: any) => tx.status === 'held')
        .reduce((sum: number, tx: any) => sum + Number(tx.amount || 0), 0),
      released_30d: mapped
        .filter((tx: any) => tx.status === 'released' && now - new Date(tx.created_at).getTime() <= days30)
        .reduce((sum: number, tx: any) => sum + Number(tx.amount || 0), 0),
      active_escrows: new Set(mapped.filter((tx: any) => tx.status === 'held').map((tx: any) => tx.project_id)).size,
      frozen_accounts: mapped.filter((tx: any) => tx.status === 'frozen').length,
    }

    return res.status(200).json({ stats, transactions: filtered })
  } catch (err) {
    console.error('Error in /admin/escrow GET:', err)
    return res.status(500).json({ error: 'Failed to fetch escrow data' })
  }
})
router.post('/escrow/transactions/:id/retry', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { data, error } = await supabase
      .from('transactions')
      .update({ status: 'processing' })
      .eq('id', id)
      .select('id, status')

    if (error) {
      console.error('Escrow retry error:', error)
      return res.status(500).json({ error: 'Failed to retry transaction' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Transaction not found' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'RETRY_TRANSACTION',
      targetType: 'transaction',
      targetId: id,
      newValue: { status: 'processing' },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin retried transaction',
    })

    return res.status(200).json({ success: true, transaction: data[0] })
  } catch (err) {
    console.error('Error in /admin/escrow/transactions/:id/retry POST:', err)
    return res.status(500).json({ error: 'Failed to retry transaction' })
  }
})
router.post('/escrow/transactions/:id/refund', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { data: txn, error: txnError } = await supabase
      .from('transactions')
      .select('id, project_id, from_user_id, to_user_id, amount')
      .eq('id', id)
      .single()

    if (txnError || !txn) {
      return res.status(404).json({ error: 'Transaction not found' })
    }

    const amount = Number(txn.amount || 0)
    const { error: insertError } = await supabase
      .from('transactions')
      .insert({
        project_id: txn.project_id,
        from_user_id: txn.to_user_id,
        to_user_id: txn.from_user_id,
        amount,
        platform_fee: 0,
        net_amount: amount,
        type: 'refund',
        status: 'completed',
      })

    if (insertError) {
      console.error('Escrow transaction refund insert error:', insertError)
      return res.status(500).json({ error: 'Failed to create refund transaction' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'REFUND_TRANSACTION',
      targetType: 'transaction',
      targetId: id,
      newValue: { refunded_amount: amount },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin refunded transaction',
    })

    return res.status(200).json({ success: true, refunded_amount: amount })
  } catch (err) {
    console.error('Error in /admin/escrow/transactions/:id/refund POST:', err)
    return res.status(500).json({ error: 'Failed to refund transaction' })
  }
})
router.post('/escrow/transactions/:id/flag', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const reason = String(req.body?.reason || 'Flagged by admin')

    const { data, error } = await supabase
      .from('transactions')
      .update({ status: 'failed' })
      .eq('id', id)
      .select('id, status')

    if (error) {
      console.error('Escrow flag error:', error)
      return res.status(500).json({ error: 'Failed to flag transaction' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Transaction not found' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'FLAG_TRANSACTION',
      targetType: 'transaction',
      targetId: id,
      newValue: { status: 'failed', reason },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin flagged transaction',
    })

    return res.status(200).json({ success: true, transaction: data[0] })
  } catch (err) {
    console.error('Error in /admin/escrow/transactions/:id/flag POST:', err)
    return res.status(500).json({ error: 'Failed to flag transaction' })
  }
})

// ─────────────────────────────────────────────
// TDS ROUTES
// ─────────────────────────────────────────────
router.get('/tds', async (req: any, res: any) => {
  try {
    const fy = String(req.query?.fy || '').trim()

    if (fy) {
      const [startYearRaw = ''] = fy.split('-')
      const startYear = Number.parseInt(startYearRaw, 10)
      const safeStart = Number.isFinite(startYear) ? startYear : new Date().getUTCMonth() >= 3 ? new Date().getUTCFullYear() : new Date().getUTCFullYear() - 1
      const fyStart = `${safeStart}-04-01T00:00:00.000Z`
      const fyEnd = `${safeStart + 1}-03-31T23:59:59.999Z`

      const { data: rows, error: rowsError } = await supabase
        .from('transactions')
        .select('id, to_user_id, amount, tds_amount, created_at, contractor:to_user_id(id, full_name, pan_number, gst_number)')
        .eq('type', 'milestone_release')
        .eq('status', 'completed')
        .gte('created_at', fyStart)
        .lte('created_at', fyEnd)

      if (rowsError) {
        return res.status(500).json({ error: 'Failed to fetch TDS FY data' })
      }

      const byContractor = new Map<string, any>()
      for (const row of rows || []) {
        const contractor = Array.isArray((row as any).contractor) ? (row as any).contractor[0] : (row as any).contractor
        const contractorId = String((row as any).to_user_id || '')
        if (!contractorId) continue

        if (!byContractor.has(contractorId)) {
          byContractor.set(contractorId, {
            contractor_id: contractorId,
            contractor_name: contractor?.full_name || 'Unknown',
            pan: contractor?.pan_number || contractor?.gst_number || '—',
            total_paid: 0,
            tds_rate: 1,
            tds_amount: 0,
            form_16a_status: form16AStore.has(contractorId) ? 'generated' : 'pending',
          })
        }

        const bucket = byContractor.get(contractorId)
        bucket.total_paid += Number((row as any).amount || 0)
        bucket.tds_amount += Number((row as any).tds_amount || 0)
        bucket.tds_rate = bucket.total_paid > 0 ? Number(((bucket.tds_amount / bucket.total_paid) * 100).toFixed(2)) : 0
      }

      const contractors = Array.from(byContractor.values())
      const totalTds = contractors.reduce((sum, row) => sum + Number(row.tds_amount || 0), 0)
      const pendingForm16A = contractors.filter((row) => row.form_16a_status !== 'generated').length

      return res.status(200).json({
        financial_year: fy,
        summary: {
          total_tds_collected: totalTds,
          contractors_paid: contractors.length,
          pending_form_16a: pendingForm16A,
        },
        contractors,
      })
    }

    const { status = 'all' } = req.query
    const { data, error } = await supabase
      .from('transactions')
      .select(`
        id,
        project_id,
        amount,
        tds_amount,
        created_at,
        project:project_id (id, title, builder_id, contractor_id),
        builder:from_user_id (id, full_name, gst_number),
        contractor:to_user_id (id, full_name, gst_number)
      `)
      .gt('tds_amount', 0)
      .order('created_at', { ascending: false })
      .limit(200)

    if (error) {
      console.error('TDS fetch error:', error)
      return res.status(500).json({ error: 'Failed to fetch TDS logs' })
    }

    const logs = (data || []).map((row: any) => {
      const baseAmount = Number(row.amount || 0)
      const tdsAmount = Number(row.tds_amount || 0)
      const uploaded = tdsChallanStore.get(row.id)
      const tdsRate = baseAmount > 0 ? Number(((tdsAmount / baseAmount) * 100).toFixed(2)) : 1

      return {
        id: row.id,
        project_id: row.project?.id || row.project_id,
        project_title: row.project?.title || 'Unknown Project',
        builder_id: row.project?.builder_id || row.builder?.id || 'unknown-builder',
        builder_name: row.builder?.full_name || 'Builder',
        builder_pan: row.builder?.gst_number || 'PAN-NA',
        contractor_name: row.contractor?.full_name || 'Contractor',
        contractor_pan: row.contractor?.gst_number || 'PAN-NA',
        base_amount: baseAmount,
        tds_amount: tdsAmount,
        tds_rate: tdsRate,
        status: uploaded ? 'deposited' : 'pending',
        challan_url: uploaded?.challanUrl || null,
        created_at: row.created_at,
      }
    })

    const filtered = status === 'all'
      ? logs
      : logs.filter((log: any) => log.status === status)

    return res.status(200).json({ logs: filtered })
  } catch (err) {
    console.error('Error in /admin/tds GET:', err)
    return res.status(500).json({ error: 'Failed to fetch TDS logs' })
  }
})
router.put('/tds/:id/mark-deposited', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const challanFileName = req.body?.challan_file_name || 'challan.pdf'
    const challanUrl = `uploaded://${encodeURIComponent(String(challanFileName))}`

    tdsChallanStore.set(id, {
      challanUrl,
      uploadedAt: new Date().toISOString(),
    })

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'MARK_TDS_DEPOSITED',
      targetType: 'transaction',
      targetId: id,
      newValue: { challan_url: challanUrl },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'TDS challan marked as deposited',
    })

    return res.status(200).json({ success: true, id, challan_url: challanUrl, status: 'deposited' })
  } catch (err) {
    console.error('Error in /admin/tds/:id/mark-deposited PUT:', err)
    return res.status(500).json({ error: 'Failed to mark TDS as deposited' })
  }
})
router.get('/tds/export/:quarter', async (req: any, res: any) => {
  try {
    const quarterParam = String(req.params.quarter || 'all').toUpperCase()
    const now = new Date()
    const currentQuarter = `Q${Math.floor(now.getMonth() / 3) + 1}`
    const quarterToUse = quarterParam === 'CURRENT' ? currentQuarter : quarterParam

    const { data, error } = await supabase
      .from('transactions')
      .select(`
        id,
        project_id,
        amount,
        tds_amount,
        created_at,
        project:project_id (id, title)
      `)
      .gt('tds_amount', 0)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('TDS export fetch error:', error)
      return res.status(500).json({ error: 'Failed to export TDS data' })
    }

    const rows = (data || []).filter((row: any) => {
      if (quarterToUse === 'ALL') return true
      const month = new Date(row.created_at).getMonth()
      const rowQuarter = `Q${Math.floor(month / 3) + 1}`
      return rowQuarter === quarterToUse
    })

    const csvHeaders = ['transaction_id', 'project_id', 'project_title', 'base_amount', 'tds_amount', 'status', 'challan_url', 'created_at']
    const csvEscape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`

    const csvLines = rows.map((row: any) => {
      const stored = tdsChallanStore.get(row.id)
      const values = [
        row.id,
        row.project_id,
        row.project?.title || 'Unknown Project',
        row.amount,
        row.tds_amount,
        stored ? 'deposited' : 'pending',
        stored?.challanUrl || '',
        new Date(row.created_at).toISOString(),
      ]
      return values.map(csvEscape).join(',')
    })

    const csv = [csvHeaders.join(','), ...csvLines].join('\n')
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename=tds-${quarterToUse.toLowerCase()}-${now.toISOString().slice(0, 10)}.csv`)
    return res.status(200).send(csv)
  } catch (err) {
    console.error('Error in /admin/tds/export/:quarter GET:', err)
    return res.status(500).json({ error: 'Failed to export TDS data' })
  }
})

router.post('/tds/generate-16a/:contractorId', async (req: any, res: any) => {
  try {
    const { contractorId } = req.params
    const generatedAt = new Date().toISOString()

    form16AStore.set(contractorId, { generatedAt })

    await supabase.from('notifications').insert({
      user_id: contractorId,
      title: 'Form 16A Generated',
      message: 'Your quarterly Form 16A has been generated by HAQ admin and is ready for download.',
      type: 'system',
      action_url: '/contractor/tds',
      is_read: false,
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'GENERATE_FORM_16A',
      target_type: 'tds',
      target_id: contractorId,
      details: { generated_at: generatedAt },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, contractor_id: contractorId, status: 'generated', generated_at: generatedAt })
  } catch (err: any) {
    console.error('POST /admin/tds/generate-16a/:contractorId error:', err)
    return res.status(500).json({ error: 'Failed to generate Form 16A' })
  }
})

// ─────────────────────────────────────────────
// ANALYTICS, NOTIFICATIONS, SETTINGS, AUDIT
// ─────────────────────────────────────────────
router.get('/disputes/:id/full', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { data, error } = await supabase
      .from('disputes')
      .select(`
        id,
        description,
        status,
        resolution_notes,
        evidence_urls,
        created_at,
        resolved_at,
        project:project_id (
          id,
          title,
          total_amount,
          escrow_amount,
          builder:builder_id (id, full_name, email, role),
          contractor:contractor_id (id, full_name, email, role)
        ),
        raised_by_user:raised_by (id, full_name, email, role)
      `)
      .eq('id', id)
      .single()

    if (error || !data) {
      return res.status(404).json({ error: 'Dispute not found' })
    }

    const dataAny: any = data
    const projectRaw = Array.isArray(dataAny.project) ? dataAny.project[0] : dataAny.project
    const raisedRaw = Array.isArray(dataAny.raised_by_user) ? dataAny.raised_by_user[0] : dataAny.raised_by_user
    const projectBuilder = Array.isArray(projectRaw?.builder) ? projectRaw.builder[0] : projectRaw?.builder
    const projectContractor = Array.isArray(projectRaw?.contractor) ? projectRaw.contractor[0] : projectRaw?.contractor

    const createdAt = new Date(dataAny.created_at).getTime()
    const ageHours = (Date.now() - createdAt) / (1000 * 60 * 60)
    const priority = dataAny.status === 'escalated' || ageHours > 72 ? 'high' : ageHours > 24 ? 'medium' : 'low'

    const raisedRole = raisedRaw?.role
    const againstUser = raisedRole === 'builder'
      ? projectContractor
      : projectBuilder

    const resolutionWinner = dataAny.status === 'resolved_builder'
      ? 'builder'
      : dataAny.status === 'resolved_contractor'
        ? 'contractor'
        : null

    const dispute = {
      id: dataAny.id,
      description: dataAny.description,
      status: dataAny.status,
      priority,
      resolution_notes: dataAny.resolution_notes,
      evidence_urls: dataAny.evidence_urls,
      created_at: dataAny.created_at,
      resolved_at: dataAny.resolved_at,
      resolution_amount: projectRaw?.escrow_amount ? Number(projectRaw.escrow_amount) : null,
      resolution_winner: resolutionWinner,
      project: {
        id: projectRaw?.id,
        title: projectRaw?.title,
        total_amount: Number(projectRaw?.total_amount || 0),
        escrow_amount: Number(projectRaw?.escrow_amount || 0),
        builder: projectBuilder || null,
        contractor: projectContractor || null,
      },
      raised_by_user: raisedRaw || null,
      against_user: againstUser || null,
    }

    return res.status(200).json({ dispute })
  } catch (err) {
    console.error('Error in /admin/disputes/:id/full GET:', err)
    return res.status(500).json({ error: 'Failed to load dispute details' })
  }
})
router.get('/analytics', async (req: any, res: any) => {
  try {
    const buckets = buildMonthBuckets(6)
    const monthKeys = new Set(buckets.map((bucket) => bucket.key))
    const startIso = (buckets[0]?.start || new Date()).toISOString()

    const [{ data: transactions, error: txnError }, { data: users, error: usersError }, { data: disputes, error: disputesError }] = await Promise.all([
      supabase
        .from('transactions')
        .select('type, status, amount, platform_fee, created_at')
        .gte('created_at', startIso),
      supabase
        .from('users')
        .select('role, created_at')
        .gte('created_at', startIso)
        .in('role', ['builder', 'contractor']),
      supabase
        .from('disputes')
        .select('status, created_at, resolved_at')
        .gte('created_at', startIso),
    ])

    if (txnError || usersError || disputesError) {
      console.error('Analytics aggregate query error:', txnError || usersError || disputesError)
      return res.status(500).json({ error: 'Failed to fetch analytics data' })
    }

    const revenueByMonth = new Map<string, number>()
    const escrowByMonth = new Map<string, number>()
    const buildersByMonth = new Map<string, number>()
    const contractorsByMonth = new Map<string, number>()
    const resolvedByMonth = new Map<string, number>()
    const escalatedByMonth = new Map<string, number>()

    for (const txn of transactions || []) {
      const key = formatMonthKey(txn.created_at)
      if (!key || !monthKeys.has(key)) continue

      if (txn.status === 'completed' && txn.type === 'escrow_deposit') {
        escrowByMonth.set(key, (escrowByMonth.get(key) || 0) + Number(txn.amount || 0))
      }

      if (txn.status === 'completed' && txn.type === 'milestone_release') {
        revenueByMonth.set(key, (revenueByMonth.get(key) || 0) + Number(txn.platform_fee || 0))
      }
    }

    for (const row of users || []) {
      const key = formatMonthKey(row.created_at)
      if (!key || !monthKeys.has(key)) continue
      if (row.role === 'builder') {
        buildersByMonth.set(key, (buildersByMonth.get(key) || 0) + 1)
      }
      if (row.role === 'contractor') {
        contractorsByMonth.set(key, (contractorsByMonth.get(key) || 0) + 1)
      }
    }

    for (const row of disputes || []) {
      const createdKey = formatMonthKey(row.created_at)
      if (row.status === 'escalated' && createdKey && monthKeys.has(createdKey)) {
        escalatedByMonth.set(createdKey, (escalatedByMonth.get(createdKey) || 0) + 1)
      }

      if (RESOLVED_DISPUTE_STATUSES.includes(String(row.status || ''))) {
        const resolvedKey = formatMonthKey(row.resolved_at || row.created_at)
        if (resolvedKey && monthKeys.has(resolvedKey)) {
          resolvedByMonth.set(resolvedKey, (resolvedByMonth.get(resolvedKey) || 0) + 1)
        }
      }
    }

    const revenue_trends = buckets.map((bucket) => ({
      name: bucket.label,
      revenue: Math.round(revenueByMonth.get(bucket.key) || 0),
      escrow: Math.round(escrowByMonth.get(bucket.key) || 0),
    }))

    const user_growth = buckets.map((bucket) => ({
      name: bucket.label,
      builders: buildersByMonth.get(bucket.key) || 0,
      contractors: contractorsByMonth.get(bucket.key) || 0,
    }))

    const dispute_metrics = buckets.map((bucket) => ({
      name: bucket.label,
      resolved: resolvedByMonth.get(bucket.key) || 0,
      escalated: escalatedByMonth.get(bucket.key) || 0,
    }))

    return res.status(200).json({
      revenue_trends,
      user_growth,
      dispute_metrics,
    })
  } catch (err) {
    console.error('Error in /admin/analytics GET:', err)
    return res.status(500).json({ error: 'Failed to fetch analytics data' })
  }
})
router.get('/audit', async (req: any, res: any) => {
  try {
    const { resource_type, target_id, action_type, actor_role, search = '', from_date, to_date, limit = '100' } = req.query
    const parsedLimit = Number.parseInt(String(limit), 10)
    const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 500) : 100

    const applySharedFilters = (
      query: any,
      options: { supportsActionAlias: boolean; supportsActorRole: boolean },
    ) => {
      let q = query

      if (resource_type && resource_type !== 'all') {
        q = q.eq('target_type', resource_type)
      }

      if (target_id) {
        q = q.eq('target_id', target_id)
      }

      if (action_type) {
        q = options.supportsActionAlias
          ? q.or(`action_type.eq.${action_type},action.eq.${action_type}`)
          : q.eq('action_type', action_type)
      }

      if (actor_role && options.supportsActorRole) {
        q = q.eq('actor_role', actor_role)
      }

      if (from_date) {
        q = q.gte('created_at', from_date)
      }

      if (to_date) {
        q = q.lte('created_at', `${to_date}T23:59:59`)
      }

      return q.order('created_at', { ascending: false }).limit(safeLimit)
    }

    const fetchModern = async () => {
      const modernQuery = supabase
        .from('audit_log')
        .select(`
          id,
          admin_id,
          actor_id,
          actor_role,
          action_type,
          action,
          target_type,
          target_id,
          details,
          new_value,
          old_value,
          notes,
          ip_address,
          created_at,
          admin_users:admin_id (name, role)
        `)

      return applySharedFilters(modernQuery, { supportsActionAlias: true, supportsActorRole: true })
    }

    const fetchLegacy = async (withJoin = true) => {
      const selectClause = withJoin
        ? `
          id,
          admin_id,
          action_type,
          target_type,
          target_id,
          old_value,
          new_value,
          notes,
          ip_address,
          created_at,
          admin_users:admin_id (name, role)
        `
        : `
          id,
          admin_id,
          action_type,
          target_type,
          target_id,
          old_value,
          new_value,
          notes,
          ip_address,
          created_at
        `

      const legacyQuery = supabase.from('audit_log').select(selectClause)
      return applySharedFilters(legacyQuery, { supportsActionAlias: false, supportsActorRole: false })
    }

    let { data, error } = await fetchModern()

    if (error && isMissingColumnError(error)) {
      const legacyResult = await fetchLegacy(true)
      data = legacyResult.data
      error = legacyResult.error
    }

    if (error && isMissingJoinError(error)) {
      const legacyNoJoinResult = await fetchLegacy(false)
      data = legacyNoJoinResult.data
      error = legacyNoJoinResult.error
    }

    if (error) {
       console.error('Audit log fetch error:', error)
       return res.status(500).json({ error: 'Failed to fetch audit logs' })
    }

    let mapped = (data || []).map((log: any) => {
      const adminUser = Array.isArray(log.admin_users) ? log.admin_users[0] : log.admin_users

      return {
      id: log.id,
      admin_id: log.admin_id || log.actor_id || null,
      admin_name: adminUser?.name || 'System',
      admin_role: adminUser?.role || log.actor_role || 'admin',
      action: log.action_type || log.action || 'UNKNOWN',
      resource_type: log.target_type || 'unknown',
      resource_id: String(log.target_id || ''),
      details: log.details || log.new_value || {},
      old_value: log.old_value || null,
      notes: log.notes || null,
      ip_address: log.ip_address || '—',
      created_at: log.created_at,
      }
    })

    if (search) {
      const needle = String(search).toLowerCase()
      mapped = mapped.filter((row: any) =>
        String(row.admin_name || '').toLowerCase().includes(needle)
          || String(row.action || '').toLowerCase().includes(needle)
          || String(row.resource_id || '').toLowerCase().includes(needle),
      )
    }

    return res.status(200).json({ logs: mapped })
  } catch(err) {
    return res.status(500).json({ error: 'Failed to map audit logs' })
  }
})
router.get('/notifications', async (req: any, res: any) => {
  try {
    const { data, error } = await supabase
      .from('audit_log')
      .select(`
        id,
        action_type,
        action,
        new_value,
        details,
        created_at,
        admin_users:admin_id (name)
      `)
      .or('action_type.eq.ADMIN_BROADCAST,action.eq.ADMIN_BROADCAST')
      .order('created_at', { ascending: false })
      .limit(100)

    if (error) {
      console.error('Notifications history fetch error:', error)
      return res.status(500).json({ error: 'Failed to fetch notification logs' })
    }

    const logs = (data || []).map((row: any) => ({
      id: row.id,
      title: row.new_value?.title || row.details?.title || 'Untitled broadcast',
      message: row.new_value?.message || row.details?.message || '',
      target_audience: row.new_value?.target_audience || row.details?.target || 'all',
      type: row.new_value?.type || row.details?.type || 'info',
      sent_by_name: row.admin_users?.name || 'Admin',
      sent_at: row.created_at,
    }))

    return res.status(200).json({ logs })
  } catch (err) {
    console.error('Error in /admin/notifications GET:', err)
    return res.status(500).json({ error: 'Failed to fetch notification logs' })
  }
})
router.post('/notifications', async (req: any, res: any) => {
  try {
    const title = String(req.body?.title || '').trim()
    const message = String(req.body?.message || '').trim()
    const targetAudience = String(req.body?.target_audience || 'all')
    const type = String(req.body?.type || 'info')

    if (!title || !message) {
      return res.status(400).json({ error: 'Title and message are required' })
    }

    const allowedTargets = ['all', 'builders', 'contractors']
    if (!allowedTargets.includes(targetAudience)) {
      return res.status(400).json({ error: 'Invalid target_audience' })
    }

    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id, role, unsubscribed_from_alerts')

    if (usersError) {
      console.error('Notifications users fetch error:', usersError)
      return res.status(500).json({ error: 'Failed to resolve audience users' })
    }

    const recipients = (users || []).filter((u: any) => {
      if (u.unsubscribed_from_alerts) return false
      if (targetAudience === 'builders') return u.role === 'builder'
      if (targetAudience === 'contractors') return u.role === 'contractor'
      return ['builder', 'contractor'].includes(u.role)
    })

    if (recipients.length > 0) {
      const payload = recipients.map((u: any) => ({
        user_id: u.id,
        title,
        message,
        type: 'system',
        action_url: null,
      }))

      const { error: insertError } = await supabase
        .from('notifications')
        .insert(payload)

      if (insertError) {
        console.error('Notifications insert error:', insertError)
        return res.status(500).json({ error: 'Failed to queue notifications' })
      }
    }

    const sentAt = new Date().toISOString()
    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'ADMIN_BROADCAST',
      targetType: 'user',
      oldValue: null,
      newValue: {
        title,
        message,
        target_audience: targetAudience,
        type,
        recipients: recipients.length,
        sent_at: sentAt,
      },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin sent platform broadcast',
    })

    return res.status(200).json({ success: true, recipients: recipients.length, sent_at: sentAt })
  } catch (err) {
    console.error('Error in /admin/notifications POST:', err)
    return res.status(500).json({ error: 'Failed to send broadcast' })
  }
})
router.get('/settings', async (req: any, res: any) => {
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('key, value')
      .in('key', [
        'platform_fee_percentage',
        'min_project_value',
        'dispute_timeout_days',
        'dispute_sla_hours',
        'maintenance_mode',
        'kyc_required',
        'auto_release_escrow',
      ])

    if (error) {
      console.error('Settings fetch error:', error)
      return res.status(500).json({ error: 'Failed to fetch settings' })
    }

    const settings = mapPlatformSettings(data || [])
    return res.status(200).json({ settings })
  } catch (err) {
    console.error('Error in /admin/settings GET:', err)
    return res.status(500).json({ error: 'Failed to fetch settings' })
  }
})
router.put('/settings', async (req: any, res: any) => {
  try {
    const {
      platform_fee_percentage,
      minimun_project_value,
      dispute_timeout_days,
      maintenance_mode,
      kyc_required,
      auto_release_escrow,
    } = req.body || {}

    const normalized = {
      platform_fee_percentage: Number(platform_fee_percentage),
      minimun_project_value: Number(minimun_project_value),
      dispute_timeout_days: Number(dispute_timeout_days),
      maintenance_mode: Boolean(maintenance_mode),
      kyc_required: Boolean(kyc_required),
      auto_release_escrow: Boolean(auto_release_escrow),
    }

    if (!Number.isFinite(normalized.platform_fee_percentage) || normalized.platform_fee_percentage < 0 || normalized.platform_fee_percentage > 100) {
      return res.status(400).json({ error: 'Invalid platform_fee_percentage' })
    }
    if (!Number.isFinite(normalized.minimun_project_value) || normalized.minimun_project_value < 0) {
      return res.status(400).json({ error: 'Invalid minimun_project_value' })
    }
    if (!Number.isFinite(normalized.dispute_timeout_days) || normalized.dispute_timeout_days < 1 || normalized.dispute_timeout_days > 365) {
      return res.status(400).json({ error: 'Invalid dispute_timeout_days' })
    }

    const { data: existingRows, error: existingError } = await supabase
      .from('platform_settings')
      .select('key, value')
      .in('key', [
        'platform_fee_percentage',
        'min_project_value',
        'dispute_timeout_days',
        'dispute_sla_hours',
        'maintenance_mode',
        'kyc_required',
        'auto_release_escrow',
      ])

    if (existingError) {
      console.error('Settings prefetch error:', existingError)
      return res.status(500).json({ error: 'Failed to update settings' })
    }

    const payload = [
      {
        key: 'platform_fee_percentage',
        value: String(normalized.platform_fee_percentage),
        description: 'Commission on each milestone release',
        updated_by: req.adminUser?.id || null,
        updated_at: new Date().toISOString(),
      },
      {
        key: 'min_project_value',
        value: String(normalized.minimun_project_value),
        description: 'Minimum allowable project value in INR',
        updated_by: req.adminUser?.id || null,
        updated_at: new Date().toISOString(),
      },
      {
        key: 'dispute_timeout_days',
        value: String(normalized.dispute_timeout_days),
        description: 'Days before dispute timeout actions are triggered',
        updated_by: req.adminUser?.id || null,
        updated_at: new Date().toISOString(),
      },
      {
        key: 'dispute_sla_hours',
        value: String(normalized.dispute_timeout_days * 24),
        description: 'Hours before dispute auto-escalates',
        updated_by: req.adminUser?.id || null,
        updated_at: new Date().toISOString(),
      },
      {
        key: 'maintenance_mode',
        value: String(normalized.maintenance_mode),
        description: 'Whether platform is in maintenance lock mode',
        updated_by: req.adminUser?.id || null,
        updated_at: new Date().toISOString(),
      },
      {
        key: 'kyc_required',
        value: String(normalized.kyc_required),
        description: 'Whether KYC is required to operate',
        updated_by: req.adminUser?.id || null,
        updated_at: new Date().toISOString(),
      },
      {
        key: 'auto_release_escrow',
        value: String(normalized.auto_release_escrow),
        description: 'Whether milestone escrow is auto-released',
        updated_by: req.adminUser?.id || null,
        updated_at: new Date().toISOString(),
      },
    ]

    const { error } = await supabase
      .from('platform_settings')
      .upsert(payload, { onConflict: 'key' })

    if (error) {
      console.error('Settings update error:', error)
      return res.status(500).json({ error: 'Failed to update settings' })
    }

    const oldSettings = mapPlatformSettings(existingRows || [])
    const newSettings = {
      id: SETTINGS_DEFAULTS.id,
      ...normalized,
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'UPDATE_PLATFORM_SETTINGS',
      targetType: 'settings',
      oldValue: oldSettings,
      newValue: newSettings,
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin updated platform settings from dashboard',
    })

    return res.status(200).json({ success: true, settings: newSettings })
  } catch (err) {
    console.error('Error in /admin/settings PUT:', err)
    return res.status(500).json({ error: 'Failed to update settings' })
  }
})
router.post('/settings/reconcile', async (req: any, res: any) => {
  try {
    const now = new Date().toISOString()
    const defaults: Record<string, string> = {
      platform_fee_percentage: String(SETTINGS_DEFAULTS.platform_fee_percentage),
      min_project_value: String(SETTINGS_DEFAULTS.minimun_project_value),
      dispute_timeout_days: String(SETTINGS_DEFAULTS.dispute_timeout_days),
      dispute_sla_hours: String(SETTINGS_DEFAULTS.dispute_timeout_days * 24),
      maintenance_mode: String(SETTINGS_DEFAULTS.maintenance_mode),
      kyc_required: String(SETTINGS_DEFAULTS.kyc_required),
      auto_release_escrow: String(SETTINGS_DEFAULTS.auto_release_escrow),
    }

    const payload = REQUIRED_PLATFORM_SETTINGS.map((key) => ({
      key,
      value: defaults[key],
      updated_by: req.adminUser?.id || null,
      updated_at: now,
      description: `Auto-reconciled setting: ${key}`,
    }))

    const { error } = await supabase
      .from('platform_settings')
      .upsert(payload, { onConflict: 'key' })

    if (error) {
      console.error('Settings reconcile error:', error)
      return res.status(500).json({ error: 'Failed to reconcile settings' })
    }

    await logAdminAction({
      adminId: req.adminUser?.id,
      actionType: 'RECONCILE_PLATFORM_SETTINGS',
      targetType: 'settings',
      newValue: { reconciled_keys: REQUIRED_PLATFORM_SETTINGS, at: now },
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
      notes: 'Admin reconciled platform settings',
    })

    return res.status(200).json({ success: true, reconciled_keys: REQUIRED_PLATFORM_SETTINGS })
  } catch (err) {
    console.error('Error in /admin/settings/reconcile POST:', err)
    return res.status(500).json({ error: 'Failed to reconcile settings' })
  }
})
router.get('/settings/health', async (req: any, res: any) => {
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('key, value, updated_at')

    if (error) {
      console.error('Settings health fetch error:', error)
      return res.status(500).json({ error: 'Failed to fetch settings health' })
    }

    const found = new Set((data || []).map((row: any) => row.key))
    const missing = REQUIRED_PLATFORM_SETTINGS.filter((k) => !found.has(k))
    const latestUpdatedAt = (data || []).reduce((acc: string | null, row: any) => {
      if (!acc) return row.updated_at || null
      if (!row.updated_at) return acc
      return new Date(row.updated_at).getTime() > new Date(acc).getTime() ? row.updated_at : acc
    }, null)

    return res.status(200).json({
      ok: missing.length === 0,
      total_settings: (data || []).length,
      required_settings: REQUIRED_PLATFORM_SETTINGS.length,
      missing,
      last_updated_at: latestUpdatedAt,
    })
  } catch (err) {
    console.error('Error in /admin/settings/health GET:', err)
    return res.status(500).json({ error: 'Failed to fetch settings health' })
  }
})

// ─────────────────────────────────────────────
// REQUIRED CONTRACT ENDPOINT ALIASES (REAL DATA)
// ─────────────────────────────────────────────

router.get('/sidebar-counts', async (req: any, res: any) => {
  try {
    const [
      { count: openDisputes },
      { count: pendingEscrow },
      { count: flaggedTransactions },
      { count: pendingDocs },
      { count: unverifiedContractors },
    ] = await Promise.all([
      supabase.from('disputes').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('escrow_funding_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending_verification'),
      supabase.from('transactions').select('id', { count: 'exact', head: true }).gt('amount', 500000),
      supabase.from('kyc_documents').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'contractor').eq('aadhaar_verified', false),
    ])

    return res.status(200).json({
      open_disputes: openDisputes || 0,
      pending_kyc: (pendingDocs || 0) + (unverifiedContractors || 0),
      pending_escrow_verifications: pendingEscrow || 0,
      flagged_transactions: flaggedTransactions || 0,
    })
  } catch (err: any) {
    console.error('GET /admin/sidebar-counts error:', err)
    return res.status(500).json({ error: 'Failed to fetch sidebar counts' })
  }
})

router.get('/overview-stats', async (req: any, res: any) => {
  try {
    const current = getMonthBounds(0)
    const previous = getMonthBounds(-1)
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()

    const [
      { data: currentTxns },
      { data: previousTxns },
      { count: openDisputes },
      { count: pendingDocs },
      { count: urgentDocs },
      { count: unverifiedContractors },
    ] = await Promise.all([
      supabase
        .from('transactions')
        .select('amount, platform_fee')
        .eq('type', 'milestone_release')
        .eq('status', 'completed')
        .gte('created_at', current.startIso)
        .lt('created_at', current.endIso),
      supabase
        .from('transactions')
        .select('amount, platform_fee')
        .eq('type', 'milestone_release')
        .eq('status', 'completed')
        .gte('created_at', previous.startIso)
        .lt('created_at', previous.endIso),
      supabase.from('disputes').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('kyc_documents').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase
        .from('kyc_documents')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending')
        .lt('created_at', threeDaysAgo),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'contractor').eq('aadhaar_verified', false),
    ])

    const releasedThisMonth = (currentTxns || []).reduce((sum: number, txn: any) => sum + Number(txn.amount || 0), 0)
    const releasedLastMonth = (previousTxns || []).reduce((sum: number, txn: any) => sum + Number(txn.amount || 0), 0)
    const revenueThisMonth = (currentTxns || []).reduce((sum: number, txn: any) => sum + Number(txn.platform_fee || 0), 0)
    const revenueLastMonth = (previousTxns || []).reduce((sum: number, txn: any) => sum + Number(txn.platform_fee || 0), 0)

    return res.status(200).json({
      released_this_month: releasedThisMonth,
      released_last_month: releasedLastMonth,
      released_trend_pct: percentChange(releasedThisMonth, releasedLastMonth),
      open_disputes: openDisputes || 0,
      pending_kyc: (pendingDocs || 0) + (unverifiedContractors || 0),
      urgent_kyc: urgentDocs || 0,
      platform_revenue_mtd: revenueThisMonth,
      platform_revenue_last_month: revenueLastMonth,
      platform_revenue_trend_pct: percentChange(revenueThisMonth, revenueLastMonth),
    })
  } catch (err: any) {
    console.error('GET /admin/overview-stats error:', err)
    return res.status(500).json({ error: 'Failed to fetch overview stats' })
  }
})

router.get('/bidding-stats', async (req: any, res: any) => {
  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const { count: bidsToday, error: bidsTodayError } = await supabase
      .from('project_bids')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', today.toISOString())

    if (bidsTodayError) throw bidsTodayError

    const { count: acceptedToday, error: acceptedTodayError } = await supabase
      .from('project_bids')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'accepted')
      .gte('selected_at', today.toISOString())

    if (acceptedTodayError) throw acceptedTodayError

    const { data: avgData, error: avgDataError } = await supabase
      .from('projects')
      .select('total_bids')
      .eq('bidding_enabled', true)
      .gt('total_bids', 0)

    if (avgDataError) throw avgDataError

    const avgBids = avgData && avgData.length > 0
      ? (avgData.reduce((sum: number, row: any) => sum + Number(row.total_bids || 0), 0) / avgData.length).toFixed(1)
      : '0'

    const { data: acceptedBids, error: acceptedBidsError } = await supabase
      .from('project_bids')
      .select('discount_percentage')
      .eq('status', 'accepted')
      .not('discount_percentage', 'is', null)

    if (acceptedBidsError) throw acceptedBidsError

    const avgDiscount = acceptedBids && acceptedBids.length > 0
      ? (acceptedBids.reduce((sum: number, row: any) => sum + Number(row.discount_percentage || 0), 0) / acceptedBids.length).toFixed(1)
      : '0'

    const { data: topProjects, error: topProjectsError } = await supabase
      .from('projects')
      .select(`
        id, title, total_bids, lowest_bid, total_amount, status,
        builder:users!builder_id(full_name)
      `)
      .eq('bidding_enabled', true)
      .gt('total_bids', 0)
      .order('total_bids', { ascending: false })
      .limit(5)

    if (topProjectsError) throw topProjectsError

    return res.status(200).json({
      bids_today: bidsToday || 0,
      accepted_today: acceptedToday || 0,
      avg_bids_per_project: Number.parseFloat(avgBids),
      avg_winning_discount: Number.parseFloat(avgDiscount),
      top_projects: topProjects || [],
    })
  } catch (err: any) {
    console.error('GET /admin/bidding-stats error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch bidding stats' })
  }
})

router.get('/charts/escrow-flow', async (req: any, res: any) => {
  try {
    const now = new Date()
    const start = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000)
    const weekMs = 7 * 24 * 60 * 60 * 1000
    const buckets = [
      { week: 'Week 1', funded: 0, released: 0, fees: 0 },
      { week: 'Week 2', funded: 0, released: 0, fees: 0 },
      { week: 'Week 3', funded: 0, released: 0, fees: 0 },
      { week: 'Week 4', funded: 0, released: 0, fees: 0 },
    ]

    const [{ data: fundedRows }, { data: transactionRows }] = await Promise.all([
      supabase
        .from('escrow_funding_requests')
        .select('amount, created_at')
        .eq('status', 'verified')
        .gte('created_at', start.toISOString()),
      supabase
        .from('transactions')
        .select('amount, platform_fee, type, status, created_at')
        .eq('status', 'completed')
        .gte('created_at', start.toISOString()),
    ])

    for (const row of fundedRows || []) {
      const idx = Math.min(3, Math.max(0, Math.floor((new Date(String((row as any).created_at)).getTime() - start.getTime()) / weekMs)))
      const bucket = buckets[idx]
      if (!bucket) continue
      bucket.funded += Number((row as any).amount || 0)
    }

    for (const row of transactionRows || []) {
      const idx = Math.min(3, Math.max(0, Math.floor((new Date(String((row as any).created_at)).getTime() - start.getTime()) / weekMs)))
      const bucket = buckets[idx]
      if (!bucket) continue
      bucket.fees += Number((row as any).platform_fee || 0)
      if ((row as any).type === 'milestone_release') {
        bucket.released += Number((row as any).amount || 0)
      }
    }

    return res.status(200).json({ weeks: buckets })
  } catch (err: any) {
    console.error('GET /admin/charts/escrow-flow error:', err)
    return res.status(500).json({ error: 'Failed to fetch escrow flow chart' })
  }
})

router.get('/charts/project-status', async (req: any, res: any) => {
  try {
    const { data } = await supabase.from('projects').select('status')
    const counts = {
      open: 0,
      funded: 0,
      in_progress: 0,
      completed: 0,
      disputed: 0,
      cancelled: 0,
      total: 0,
    }

    for (const row of data || []) {
      const key = String((row as any).status || '') as keyof typeof counts
      if (key in counts && key !== 'total') counts[key] += 1
      counts.total += 1
    }

    return res.status(200).json(counts)
  } catch (err: any) {
    console.error('GET /admin/charts/project-status error:', err)
    return res.status(500).json({ error: 'Failed to fetch project status chart' })
  }
})

router.get('/charts/user-growth', async (req: any, res: any) => {
  try {
    const now = new Date()
    const start = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000)
    const weekMs = 7 * 24 * 60 * 60 * 1000
    const buckets = [
      { week: 'W1', contractors: 0, builders: 0 },
      { week: 'W2', contractors: 0, builders: 0 },
      { week: 'W3', contractors: 0, builders: 0 },
      { week: 'W4', contractors: 0, builders: 0 },
    ]

    const { data } = await supabase
      .from('users')
      .select('role, created_at')
      .gte('created_at', start.toISOString())
      .in('role', ['builder', 'contractor'])

    for (const row of data || []) {
      const idx = Math.min(3, Math.max(0, Math.floor((new Date(String((row as any).created_at)).getTime() - start.getTime()) / weekMs)))
      const bucket = buckets[idx]
      if (!bucket) continue
      if ((row as any).role === 'builder') bucket.builders += 1
      if ((row as any).role === 'contractor') bucket.contractors += 1
    }

    return res.status(200).json({ weeks: buckets })
  } catch (err: any) {
    console.error('GET /admin/charts/user-growth error:', err)
    return res.status(500).json({ error: 'Failed to fetch user growth chart' })
  }
})

router.get('/activity-feed', async (req: any, res: any) => {
  try {
    const limit = parseLimit(req.query.limit, 10, 50)

    const [usersRes, fundedRes, releasedRes, disputesRes, kycRes, projectsRes] = await Promise.all([
      supabase
        .from('users')
        .select('id, full_name, role, city, created_at')
        .order('created_at', { ascending: false })
        .limit(limit * 2),
      supabase
        .from('escrow_funding_requests')
        .select('id, project_id, amount, created_at, status')
        .eq('status', 'verified')
        .order('created_at', { ascending: false })
        .limit(limit * 2),
      supabase
        .from('transactions')
        .select('id, project_id, amount, created_at, type, status')
        .eq('type', 'milestone_release')
        .eq('status', 'completed')
        .order('created_at', { ascending: false })
        .limit(limit * 2),
      supabase
        .from('disputes')
        .select('id, project_id, created_at')
        .order('created_at', { ascending: false })
        .limit(limit * 2),
      supabase
        .from('kyc_documents')
        .select('id, user_id, document_type, created_at, user:user_id(full_name, role)')
        .order('created_at', { ascending: false })
        .limit(limit * 2),
      supabase
        .from('projects')
        .select('id, title, total_amount, created_at')
        .order('created_at', { ascending: false })
        .limit(limit * 2),
    ])

    const events: Array<any> = []

    for (const row of usersRes.data || []) {
      events.push({
        type: 'user_registered',
        message: `New ${(row as any).role || 'user'} registered - ${(row as any).full_name || 'User'}${(row as any).city ? `, ${(row as any).city}` : ''}`,
        timestamp: (row as any).created_at,
        icon: 'user-plus',
        user_id: (row as any).id,
      })
    }

    for (const row of fundedRes.data || []) {
      events.push({
        type: 'escrow_funded',
        message: `Escrow funded - Project #${String((row as any).project_id || '').slice(0, 8)} ${formatCompactInr(Number((row as any).amount || 0))}`,
        timestamp: (row as any).created_at,
        icon: 'wallet',
        project_id: (row as any).project_id,
      })
    }

    for (const row of releasedRes.data || []) {
      events.push({
        type: 'milestone_approved',
        message: `Milestone approved - Project #${String((row as any).project_id || '').slice(0, 8)}`,
        timestamp: (row as any).created_at,
        icon: 'badge-check',
        project_id: (row as any).project_id,
      })
    }

    for (const row of disputesRes.data || []) {
      events.push({
        type: 'dispute_raised',
        message: `Dispute raised - Project #${String((row as any).project_id || '').slice(0, 8)}`,
        timestamp: (row as any).created_at,
        icon: 'alert-triangle',
        project_id: (row as any).project_id,
      })
    }

    for (const row of kycRes.data || []) {
      const linkedUser = Array.isArray((row as any).user) ? (row as any).user[0] : (row as any).user
      events.push({
        type: 'kyc_submitted',
        message: `KYC submitted - ${(linkedUser?.role || 'user')}: ${linkedUser?.full_name || 'Unknown'}`,
        timestamp: (row as any).created_at,
        icon: 'shield-check',
        user_id: (row as any).user_id,
      })
    }

    for (const row of projectsRes.data || []) {
      events.push({
        type: 'project_created',
        message: `New project posted - ${(row as any).title || 'Untitled'} ${formatCompactInr(Number((row as any).total_amount || 0))}`,
        timestamp: (row as any).created_at,
        icon: 'folder-plus',
        project_id: (row as any).id,
      })
    }

    events.sort((a, b) => new Date(String(b.timestamp)).getTime() - new Date(String(a.timestamp)).getTime())

    return res.status(200).json({ events: events.slice(0, limit) })
  } catch (err: any) {
    console.error('GET /admin/activity-feed error:', err)
    return res.status(500).json({ error: 'Failed to fetch activity feed' })
  }
})

router.get('/action-queue', async (req: any, res: any) => {
  try {
    const now = new Date()
    const cutoff48h = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString()
    const cutoff4h = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString()
    const cutoff7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const weekStart = new Date(now)
    weekStart.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7))
    weekStart.setUTCHours(0, 0, 0, 0)

    const [
      { count: agedDisputes },
      { count: pendingKycDocs },
      { count: largeTransactions },
      { count: pendingEscrow },
      { count: newContractorsPending },
      { count: staleOpenProjects },
    ] = await Promise.all([
      supabase
        .from('disputes')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'open')
        .lt('created_at', cutoff48h),
      supabase
        .from('kyc_documents')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending')
        .in('document_type', ['aadhaar', 'gst']),
      supabase.from('transactions').select('id', { count: 'exact', head: true }).gt('amount', 500000),
      supabase
        .from('escrow_funding_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending_verification')
        .lt('created_at', cutoff4h),
      supabase
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'contractor')
        .eq('aadhaar_verified', false)
        .gte('created_at', weekStart.toISOString()),
      supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'open')
        .is('contractor_id', null)
        .lt('created_at', cutoff7d),
    ])

    const urgent = [
      {
        key: 'urgent_disputes',
        label: `${agedDisputes || 0} disputes awaiting resolution (>48 hours)`,
        count: agedDisputes || 0,
        href: '/admin/disputes?filter=urgent',
      },
      {
        key: 'pending_kyc_docs',
        label: `${pendingKycDocs || 0} KYC documents need manual review`,
        count: pendingKycDocs || 0,
        href: '/admin/kyc?filter=pending',
      },
      {
        key: 'large_transactions',
        label: `${largeTransactions || 0} transactions above ₹5L need AML review`,
        count: largeTransactions || 0,
        href: '/admin/escrow?filter=large',
      },
      {
        key: 'pending_escrow_verification',
        label: `${pendingEscrow || 0} escrow funding requests pending >4 hours`,
        count: pendingEscrow || 0,
        href: '/admin/escrow?filter=pending',
      },
    ]

    const thisWeek = [
      {
        key: 'new_contractors_pending_verification',
        label: `${newContractorsPending || 0} new contractors pending verification`,
        count: newContractorsPending || 0,
        href: '/admin/users?status=unverified&role=contractor',
      },
      {
        key: 'stale_open_projects',
        label: `${staleOpenProjects || 0} projects open for >7 days with no contractor`,
        count: staleOpenProjects || 0,
        href: '/admin/projects?status=open&filter=stale',
      },
    ]

    return res.status(200).json({ urgent, this_week: thisWeek, normal: thisWeek })
  } catch (err: any) {
    console.error('GET /admin/action-queue error:', err)
    return res.status(500).json({ error: 'Failed to fetch action queue' })
  }
})

router.get('/users/counts', async (req: any, res: any) => {
  try {
    const [
      { count: total },
      { count: builders },
      { count: contractors },
      { count: verified },
      { count: banned },
    ] = await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }).neq('role', 'admin'),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'builder'),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'contractor'),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('aadhaar_verified', true),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('is_active', false),
    ])

    return res.status(200).json({
      total: total || 0,
      builders: builders || 0,
      contractors: contractors || 0,
      verified: verified || 0,
      banned: banned || 0,
    })
  } catch (err: any) {
    console.error('GET /admin/users/counts error:', err)
    return res.status(500).json({ error: 'Failed to fetch user counts' })
  }
})

router.get('/users/export', async (req: any, res: any) => {
  try {
    const { role = 'all', status = 'all', search = '' } = req.query as Record<string, string>

    let query = supabase
      .from('users')
      .select('id, full_name, email, role, city, aadhaar_verified, is_active, created_at')
      .neq('role', 'admin')
      .order('created_at', { ascending: false })
      .limit(5000)

    if (role !== 'all') query = query.eq('role', role)
    if (status === 'active') query = query.eq('is_active', true)
    if (status === 'banned') query = query.eq('is_active', false)
    if (search) query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,city.ilike.%${search}%`)

    const { data, error } = await query
    if (error) return res.status(500).json({ error: 'Failed to export users' })

    const headers = ['id', 'full_name', 'email', 'role', 'city', 'aadhaar_verified', 'is_active', 'created_at']
    const escapeCsv = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const rows = (data || []).map((row: any) => headers.map((key) => escapeCsv(row[key])))
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n')

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename=users-${new Date().toISOString().slice(0, 10)}.csv`)
    return res.status(200).send(csv)
  } catch (err: any) {
    console.error('GET /admin/users/export error:', err)
    return res.status(500).json({ error: 'Failed to export users' })
  }
})

router.get('/projects/:id', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, description, status, city, state, project_type, total_amount, escrow_amount, builder_id, contractor_id, created_at')
      .eq('id', id)
      .single()

    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const [milestonesRes, transactionsRes, disputesRes, partiesRes] = await Promise.all([
      supabase
        .from('milestones')
        .select('id, title, amount, status, sequence_order, submitted_at, approved_at, paid_at, rejection_reason')
        .eq('project_id', id)
        .order('sequence_order', { ascending: true }),
      supabase
        .from('transactions')
        .select('id, amount, net_amount, platform_fee, tds_amount, type, status, created_at, milestone_id, from_user_id, to_user_id')
        .eq('project_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('disputes')
        .select('id, status, description, created_at, resolved_at, resolution_notes')
        .eq('project_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('users')
        .select('id, full_name, email, role')
        .in('id', [project.builder_id, project.contractor_id].filter(Boolean) as string[]),
    ])

    const usersById = new Map((partiesRes.data || []).map((u: any) => [u.id, u]))

    return res.status(200).json({
      project: {
        ...project,
        builder: usersById.get(project.builder_id) || null,
        contractor: project.contractor_id ? usersById.get(project.contractor_id) || null : null,
      },
      milestones: milestonesRes.data || [],
      transactions: transactionsRes.data || [],
      disputes: disputesRes.data || [],
    })
  } catch (err: any) {
    console.error('GET /admin/projects/:id error:', err)
    return res.status(500).json({ error: 'Failed to fetch project detail' })
  }
})

router.get('/users/:id', async (req: any, res: any) => {
  try {
    const { id } = req.params

    const { data: userRow, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .single()

    if (userError || !userRow) {
      return res.status(404).json({ error: 'User not found' })
    }

    const [{ data: projects }, { data: transactions }, { data: kycDocs }, { data: notifications }, { data: auditLogs }] = await Promise.all([
      supabase
        .from('projects')
        .select('id, title, status, total_amount, escrow_amount, builder_id, contractor_id, created_at')
        .or(`builder_id.eq.${id},contractor_id.eq.${id}`)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('transactions')
        .select('id, project_id, type, amount, net_amount, status, created_at, from_user_id, to_user_id')
        .or(`from_user_id.eq.${id},to_user_id.eq.${id}`)
        .order('created_at', { ascending: false })
        .limit(300),
      supabase
        .from('kyc_documents')
        .select('id, document_type, file_url, status, rejection_reason, created_at, verified_at')
        .eq('user_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('notifications')
        .select('id, title, message, type, is_read, action_url, created_at')
        .eq('user_id', id)
        .order('created_at', { ascending: false })
        .limit(5),
      supabase
        .from('audit_log')
        .select('id, created_at, action_type, action, target_type, target_id, details, new_value, notes')
        .eq('target_id', id)
        .order('created_at', { ascending: false })
        .limit(200),
    ])

    const role = String(userRow.role || '')
    const userProjects = projects || []
    const userTransactions = transactions || []

    const quickStats = role === 'builder'
      ? {
          total_projects: userProjects.filter((p: any) => p.builder_id === id).length,
          active_escrow: userProjects
            .filter((p: any) => p.builder_id === id && ['funded', 'in_progress'].includes(String(p.status || '')))
            .reduce((sum: number, p: any) => sum + Number(p.escrow_amount || 0), 0),
          total_released: userTransactions
            .filter((t: any) => t.from_user_id === id && t.type === 'milestone_release' && t.status === 'completed')
            .reduce((sum: number, t: any) => sum + Number(t.amount || 0), 0),
          disputes: 0,
        }
      : {
          active_projects: userProjects.filter((p: any) => p.contractor_id === id && ['funded', 'in_progress'].includes(String(p.status || ''))).length,
          total_earned: userTransactions
            .filter((t: any) => t.to_user_id === id && t.type === 'milestone_release' && t.status === 'completed')
            .reduce((sum: number, t: any) => sum + Number(t.net_amount || t.amount || 0), 0),
          completed_milestones: userTransactions.filter((t: any) => t.to_user_id === id && t.type === 'milestone_release' && t.status === 'completed').length,
          rating: Number(userRow.rating || 0),
        }

    return res.status(200).json({
      user: userRow,
      quick_stats: quickStats,
      projects: userProjects,
      transactions: userTransactions,
      kyc_documents: kycDocs || [],
      notifications: notifications || [],
      activity_log: auditLogs || [],
    })
  } catch (err: any) {
    console.error('GET /admin/users/:id error:', err)
    return res.status(500).json({ error: 'Failed to fetch user detail' })
  }
})

router.delete('/users/:id', async (req: any, res: any) => {
  try {
    const { id } = req.params

    const [activeProjectsRes, pendingTransactionsRes] = await Promise.all([
      supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .or(`builder_id.eq.${id},contractor_id.eq.${id}`)
        .in('status', ['open', 'funded', 'in_progress', 'disputed']),
      supabase
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .or(`from_user_id.eq.${id},to_user_id.eq.${id}`)
        .in('status', ['pending', 'processing']),
    ])

    if ((activeProjectsRes.count || 0) > 0 || (pendingTransactionsRes.count || 0) > 0) {
      return res.status(400).json({ error: 'User has active projects or pending transactions' })
    }

    const { data, error } = await supabase
      .from('users')
      .update({ is_active: false, deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id, full_name, email')
      .single()

    if (error || !data) {
      return res.status(404).json({ error: 'User not found' })
    }

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'DELETE_USER_SOFT',
      target_type: 'user',
      target_id: id,
      details: { deleted_at: new Date().toISOString() },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, user: data })
  } catch (err: any) {
    console.error('DELETE /admin/users/:id error:', err)
    return res.status(500).json({ error: 'Failed to delete user' })
  }
})

router.get('/disputes/:id', async (req: any, res: any) => {
  try {
    const { id } = req.params

    const { data: dispute, error: disputeError } = await supabase
      .from('disputes')
      .select('id, project_id, milestone_id, raised_by, description, evidence_urls, status, resolution_notes, resolved_at, created_at, admin_notes, admin_decision, against_user')
      .eq('id', id)
      .single()

    if (disputeError || !dispute) {
      return res.status(404).json({ error: 'Dispute not found' })
    }

    const [projectRes, milestoneRes, responsesRes] = await Promise.all([
      supabase
        .from('projects')
        .select('id, title, total_amount, builder_id, contractor_id, escrow_amount, builder:builder_id(id, full_name, email, role), contractor:contractor_id(id, full_name, email, role)')
        .eq('id', dispute.project_id)
        .single(),
      dispute.milestone_id
        ? supabase.from('milestones').select('id, title, amount, status, sequence_order').eq('id', dispute.milestone_id).single()
        : Promise.resolve({ data: null } as any),
      supabase
        .from('dispute_responses')
        .select('id, dispute_id, author_id, author_role, message, evidence_urls, created_at, author:author_id(id, full_name, role)')
        .eq('dispute_id', id)
        .order('created_at', { ascending: true }),
    ])

    const projectRaw: any = projectRes.data || null
    const builder = Array.isArray(projectRaw?.builder) ? projectRaw.builder[0] : projectRaw?.builder || null
    const contractor = Array.isArray(projectRaw?.contractor) ? projectRaw.contractor[0] : projectRaw?.contractor || null

    const relatedUserIds = [dispute.raised_by, dispute.against_user].filter(Boolean) as string[]
    const { data: relatedUsers } = relatedUserIds.length
      ? await supabase.from('users').select('id, full_name, email, role').in('id', relatedUserIds)
      : { data: [] as any[] }

    const usersById = new Map((relatedUsers || []).map((row: any) => [row.id, row]))
    const raisedByUser = usersById.get(dispute.raised_by) || null

    const fallbackAgainst = raisedByUser?.role === 'builder' ? contractor : builder
    const againstUser = usersById.get(dispute.against_user) || fallbackAgainst || null

    const createdAtMs = new Date(String(dispute.created_at)).getTime()
    const ageHours = Number.isFinite(createdAtMs) ? (Date.now() - createdAtMs) / (1000 * 60 * 60) : 0
    const priority = dispute.status === 'escalated' || ageHours > 72 ? 'high' : ageHours > 24 ? 'medium' : 'low'

    const resolutionWinner = dispute.status === 'resolved_builder'
      ? 'builder'
      : dispute.status === 'resolved_contractor'
        ? 'contractor'
        : null

    const milestoneAmount = Number((milestoneRes as any).data?.amount || 0)
    const resolutionAmount = milestoneAmount > 0 ? milestoneAmount : Number((projectRaw as any)?.escrow_amount || 0)

    return res.status(200).json({
      dispute: {
        ...dispute,
        priority,
        resolution_winner: resolutionWinner,
        resolution_amount: resolutionAmount,
        project: projectRaw
          ? {
              ...projectRaw,
              builder,
              contractor,
            }
          : null,
        milestone: milestoneRes.data || null,
        raised_by_user: raisedByUser,
        against_user: againstUser,
        responses: responsesRes.data || [],
      },
    })
  } catch (err: any) {
    console.error('GET /admin/disputes/:id error:', err)
    return res.status(500).json({ error: 'Failed to fetch dispute detail' })
  }
})

router.get('/kyc', async (req: any, res: any) => {
  try {
    const { type = 'all', status = 'pending', page = '1', limit = '20' } = req.query as Record<string, string>
    const pageNum = parseLimit(page, 1, 500)
    const limitNum = parseLimit(limit, 20, 100)
    const from = (pageNum - 1) * limitNum
    const to = from + limitNum - 1

    let query = supabase
      .from('kyc_documents')
      .select('id, user_id, document_type, file_url, status, rejection_reason, created_at, verified_at, user:user_id(id, full_name, role, email)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to)

    if (type !== 'all') query = query.eq('document_type', type)
    if (status !== 'all') query = query.eq('status', status === 'verified' ? 'verified' : status)

    const { data, error, count } = await query
    if (error) {
      return res.status(500).json({ error: 'Failed to fetch KYC queue' })
    }

    return res.status(200).json({ documents: data || [], total: count || 0, page: pageNum, total_pages: Math.ceil((count || 0) / limitNum) })
  } catch (err: any) {
    console.error('GET /admin/kyc error:', err)
    return res.status(500).json({ error: 'Failed to fetch KYC queue' })
  }
})

router.put('/kyc/:docId/verify', async (req: any, res: any) => {
  try {
    const { docId } = req.params
    const reviewedAt = new Date().toISOString()

    if (String(docId).startsWith('gst-')) {
      const userId = String(docId).replace('gst-', '')
      const { error: userError } = await supabase
        .from('users')
        .update({ updated_at: reviewedAt })
        .eq('id', userId)

      if (userError) return res.status(500).json({ error: 'Failed to verify GST number' })

      await supabase.from('notifications').insert({
        user_id: userId,
        title: 'GST Verification Complete ',
        message: 'Your GST details have been verified by HAQ admin.',
        type: 'system',
        action_url: null,
      })

      await logAudit({
        actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
        actor_role: 'admin',
        action: 'VERIFY_GST_NUMBER',
        target_type: 'kyc',
        target_id: userId,
        details: { source: 'gst_number_only' },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })

      return res.status(200).json({ success: true, user_id: userId, status: 'verified' })
    }

    const { data: doc, error: docError } = await supabase
      .from('kyc_documents')
      .select('id, user_id, document_type, status')
      .eq('id', docId)
      .single()

    if (docError || !doc) return res.status(404).json({ error: 'KYC document not found' })

    const { data: updatedDoc, error: updateError } = await supabase
      .from('kyc_documents')
      .update({
        status: 'verified',
        rejection_reason: null,
        verified_by: req.adminUser?.app_user_id || null,
        verified_at: reviewedAt,
      })
      .eq('id', docId)
      .select('*')
      .single()

    if (updateError || !updatedDoc) {
      return res.status(500).json({ error: 'Failed to verify KYC document' })
    }

    const updates: Record<string, any> = { updated_at: reviewedAt }
    if (doc.document_type === 'aadhaar') updates.aadhaar_verified = true
    if (doc.document_type === 'bocw') updates.bocw_verified = true
    if (doc.document_type === 'insurance') updates.insurance_verified = true
    if (doc.document_type === 'pan') updates.pan_verified = true

    await supabase.from('users').update(updates).eq('id', doc.user_id)

    await supabase.from('notifications').insert({
      user_id: doc.user_id,
      title: `${String(doc.document_type).toUpperCase()} Verified `,
      message: `Your ${doc.document_type} document has been verified.`,
      type: 'system',
      action_url: null,
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'VERIFY_KYC_DOCUMENT',
      target_type: 'kyc',
      target_id: String(doc.id),
      details: { user_id: doc.user_id, document_type: doc.document_type },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, document: updatedDoc })
  } catch (err: any) {
    console.error('PUT /admin/kyc/:docId/verify error:', err)
    return res.status(500).json({ error: 'Failed to verify KYC document' })
  }
})

router.put('/kyc/:docId/reject', async (req: any, res: any) => {
  try {
    const { docId } = req.params
    const reason = String(req.body?.reason || '').trim()
    if (!reason) return res.status(400).json({ error: 'Rejection reason is required' })

    const { data: doc, error: docError } = await supabase
      .from('kyc_documents')
      .select('id, user_id, document_type')
      .eq('id', docId)
      .single()

    if (docError || !doc) return res.status(404).json({ error: 'KYC document not found' })

    const reviewedAt = new Date().toISOString()
    const { data: updatedDoc, error: updateError } = await supabase
      .from('kyc_documents')
      .update({
        status: 'rejected',
        rejection_reason: reason,
        verified_by: req.adminUser?.app_user_id || null,
        verified_at: reviewedAt,
      })
      .eq('id', docId)
      .select('*')
      .single()

    if (updateError || !updatedDoc) {
      return res.status(500).json({ error: 'Failed to reject KYC document' })
    }

    await supabase.from('notifications').insert({
      user_id: doc.user_id,
      title: `${String(doc.document_type).toUpperCase()} Verification Failed`,
      message: `Your ${doc.document_type} verification failed. Reason: ${reason}`,
      type: 'system',
      action_url: null,
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'REJECT_KYC_DOCUMENT',
      target_type: 'kyc',
      target_id: String(doc.id),
      details: { user_id: doc.user_id, document_type: doc.document_type, reason },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, document: updatedDoc })
  } catch (err: any) {
    console.error('PUT /admin/kyc/:docId/reject error:', err)
    return res.status(500).json({ error: 'Failed to reject KYC document' })
  }
})

router.get('/escrow/funding-requests', async (req: any, res: any) => {
  try {
    const { status = 'all' } = req.query as Record<string, string>

    let query = supabase
      .from('escrow_funding_requests')
      .select('id, project_id, builder_id, amount, utr_number, screenshot_url, status, rejection_reason, created_at, verified_at, project:project_id(id, title, status), builder:builder_id(id, full_name, email)')
      .order('created_at', { ascending: false })
      .limit(500)

    if (status !== 'all') query = query.eq('status', status)

    const { data, error } = await query
    if (error) return res.status(500).json({ error: 'Failed to fetch funding requests' })

    const rows = (data || []).map((row: any) => ({
      ...row,
      short_id: String(row.id).slice(0, 8).toUpperCase(),
      submitted_hours_ago: Math.max(0, Math.floor((Date.now() - new Date(row.created_at).getTime()) / (1000 * 60 * 60))),
    }))

    return res.status(200).json({ requests: rows })
  } catch (err: any) {
    console.error('GET /admin/escrow/funding-requests error:', err)
    return res.status(500).json({ error: 'Failed to fetch funding requests' })
  }
})

router.put('/escrow/:requestId/verify', async (req: any, res: any) => {
  try {
    const { requestId } = req.params

    const { data: request, error: requestError } = await supabase
      .from('escrow_funding_requests')
      .select('id, project_id, builder_id, amount, status')
      .eq('id', requestId)
      .single()

    if (requestError || !request) return res.status(404).json({ error: 'Funding request not found' })
    if (request.status !== 'pending_verification') {
      return res.status(400).json({ error: `Cannot verify request in status: ${request.status}` })
    }

    const nowIso = new Date().toISOString()
    const [{ error: requestUpdateError }, { data: project }] = await Promise.all([
      supabase
        .from('escrow_funding_requests')
        .update({
          status: 'verified',
          verified_by: req.adminUser?.app_user_id || null,
          verified_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', requestId),
      supabase.from('projects').select('id, title, status, escrow_amount').eq('id', request.project_id).single(),
    ])

    if (requestUpdateError) {
      return res.status(500).json({ error: 'Failed to verify funding request' })
    }

    const currentEscrow = Number(project?.escrow_amount || 0)
    const nextEscrow = currentEscrow + Number(request.amount || 0)
    const nextStatus = project?.status === 'open' ? 'funded' : project?.status

    // BUG FIX: ensure escrow amount and status are updated atomically on verification.
    const { error: projectUpdateError } = await supabase
      .from('projects')
      .update({ escrow_amount: nextEscrow, status: nextStatus, updated_at: nowIso })
      .eq('id', request.project_id)

    if (projectUpdateError) {
      return res.status(500).json({ error: 'Funding verified but failed to update project escrow' })
    }

    await supabase.from('transactions').insert({
      project_id: request.project_id,
      milestone_id: null,
      from_user_id: request.builder_id,
      to_user_id: null,
      amount: Number(request.amount || 0),
      platform_fee: 0,
      net_amount: Number(request.amount || 0),
      tds_amount: 0,
      type: 'escrow_deposit',
      status: 'completed',
      utr_number: null,
      created_at: nowIso,
    })

    await supabase.from('notifications').insert({
      user_id: request.builder_id,
      title: 'Escrow Payment Verified ',
      message: `Your escrow payment of ${formatCompactInr(Number(request.amount || 0))} has been verified. Your project is now active for contractors.`,
      type: 'payment',
      action_url: '/builder/payments',
      is_read: false,
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'VERIFY_ESCROW_FUNDING',
      target_type: 'payment',
      target_id: requestId,
      details: { project_id: request.project_id, amount: Number(request.amount || 0), escrow_after: nextEscrow, project_status: nextStatus },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, project_id: request.project_id, escrow_amount: nextEscrow, status: nextStatus })
  } catch (err: any) {
    console.error('PUT /admin/escrow/:requestId/verify error:', err)
    return res.status(500).json({ error: 'Failed to verify escrow funding request' })
  }
})

router.put('/escrow/:requestId/reject', async (req: any, res: any) => {
  try {
    const { requestId } = req.params
    const reason = String(req.body?.reason || '').trim()
    if (!reason) return res.status(400).json({ error: 'Rejection reason is required' })

    const { data: request, error: requestError } = await supabase
      .from('escrow_funding_requests')
      .select('id, project_id, builder_id, amount, status')
      .eq('id', requestId)
      .single()

    if (requestError || !request) return res.status(404).json({ error: 'Funding request not found' })

    const nowIso = new Date().toISOString()
    const { error: updateError } = await supabase
      .from('escrow_funding_requests')
      .update({ status: 'rejected', rejection_reason: reason, verified_by: req.adminUser?.app_user_id || null, verified_at: nowIso, updated_at: nowIso })
      .eq('id', requestId)

    if (updateError) return res.status(500).json({ error: 'Failed to reject funding request' })

    await supabase.from('notifications').insert({
      user_id: request.builder_id,
      title: 'Escrow Verification Failed',
      message: `Your escrow payment could not be verified. Reason: ${reason}. Please contact support@haq.in`,
      type: 'payment',
      action_url: '/builder/payments',
      is_read: false,
    })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'REJECT_ESCROW_FUNDING',
      target_type: 'payment',
      target_id: requestId,
      details: { project_id: request.project_id, amount: Number(request.amount || 0), reason },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true })
  } catch (err: any) {
    console.error('PUT /admin/escrow/:requestId/reject error:', err)
    return res.status(500).json({ error: 'Failed to reject escrow funding request' })
  }
})

router.get('/analytics/platform-overview', async (req: any, res: any) => {
  try {
    const { period, from, to } = req.query as Record<string, string>
    const range = getPeriodRange(period, from, to)
    const buckets = buildBucketSeries(range.start, range.end, range.bucket)

    const [usersRes, projectsRes, fundedRes, revenueRes] = await Promise.all([
      supabase
        .from('users')
        .select('created_at, role')
        .gte('created_at', range.start.toISOString())
        .lte('created_at', range.end.toISOString())
        .in('role', ['builder', 'contractor']),
      supabase
        .from('projects')
        .select('created_at')
        .gte('created_at', range.start.toISOString())
        .lte('created_at', range.end.toISOString()),
      supabase
        .from('escrow_funding_requests')
        .select('created_at, amount')
        .eq('status', 'verified')
        .gte('created_at', range.start.toISOString())
        .lte('created_at', range.end.toISOString()),
      supabase
        .from('transactions')
        .select('created_at, platform_fee')
        .eq('type', 'milestone_release')
        .eq('status', 'completed')
        .gte('created_at', range.start.toISOString())
        .lte('created_at', range.end.toISOString()),
    ])

    const userMap = new Map<string, number>()
    const projectMap = new Map<string, number>()
    const escrowMap = new Map<string, number>()
    const revenueMap = new Map<string, number>()

    for (const row of usersRes.data || []) {
      const key = getBucketKey((row as any).created_at, range.bucket)
      if (!key) continue
      userMap.set(key, (userMap.get(key) || 0) + 1)
    }

    for (const row of projectsRes.data || []) {
      const key = getBucketKey((row as any).created_at, range.bucket)
      if (!key) continue
      projectMap.set(key, (projectMap.get(key) || 0) + 1)
    }

    for (const row of fundedRes.data || []) {
      const key = getBucketKey((row as any).created_at, range.bucket)
      if (!key) continue
      escrowMap.set(key, (escrowMap.get(key) || 0) + Number((row as any).amount || 0))
    }

    for (const row of revenueRes.data || []) {
      const key = getBucketKey((row as any).created_at, range.bucket)
      if (!key) continue
      revenueMap.set(key, (revenueMap.get(key) || 0) + Number((row as any).platform_fee || 0))
    }

    const points = buckets.map((bucket) => ({
      label: bucket.label,
      new_users: userMap.get(bucket.key) || 0,
      new_projects: projectMap.get(bucket.key) || 0,
      escrow_funded: Math.round(escrowMap.get(bucket.key) || 0),
      revenue: Math.round(revenueMap.get(bucket.key) || 0),
    }))

    return res.status(200).json({ points })
  } catch (err: any) {
    console.error('GET /admin/analytics/platform-overview error:', err)
    return res.status(500).json({ error: 'Failed to fetch platform overview analytics' })
  }
})

router.get('/analytics/revenue', async (req: any, res: any) => {
  try {
    const { period, from, to } = req.query as Record<string, string>
    const range = getPeriodRange(period, from, to)
    const buckets = buildBucketSeries(range.start, range.end, range.bucket)

    const { data } = await supabase
      .from('transactions')
      .select('created_at, platform_fee, tds_amount')
      .eq('type', 'milestone_release')
      .eq('status', 'completed')
      .gte('created_at', range.start.toISOString())
      .lte('created_at', range.end.toISOString())

    const feeMap = new Map<string, number>()
    const tdsMap = new Map<string, number>()

    for (const row of data || []) {
      const key = getBucketKey((row as any).created_at, range.bucket)
      if (!key) continue
      feeMap.set(key, (feeMap.get(key) || 0) + Number((row as any).platform_fee || 0))
      tdsMap.set(key, (tdsMap.get(key) || 0) + Number((row as any).tds_amount || 0))
    }

    const points = buckets.map((bucket) => ({
      label: bucket.label,
      platform_fees: Math.round(feeMap.get(bucket.key) || 0),
      tds_collected: Math.round(tdsMap.get(bucket.key) || 0),
    }))

    return res.status(200).json({ points })
  } catch (err: any) {
    console.error('GET /admin/analytics/revenue error:', err)
    return res.status(500).json({ error: 'Failed to fetch revenue analytics' })
  }
})

router.get('/analytics/users', async (req: any, res: any) => {
  try {
    const { period, from, to } = req.query as Record<string, string>
    const range = getPeriodRange(period, from, to)
    const buckets = buildBucketSeries(range.start, range.end, range.bucket)

    const { data } = await supabase
      .from('users')
      .select('created_at, role')
      .gte('created_at', range.start.toISOString())
      .lte('created_at', range.end.toISOString())
      .in('role', ['builder', 'contractor'])

    const buildersMap = new Map<string, number>()
    const contractorsMap = new Map<string, number>()

    for (const row of data || []) {
      const key = getBucketKey((row as any).created_at, range.bucket)
      if (!key) continue
      if ((row as any).role === 'builder') buildersMap.set(key, (buildersMap.get(key) || 0) + 1)
      if ((row as any).role === 'contractor') contractorsMap.set(key, (contractorsMap.get(key) || 0) + 1)
    }

    const points = buckets.map((bucket) => ({
      label: bucket.label,
      builders: buildersMap.get(bucket.key) || 0,
      contractors: contractorsMap.get(bucket.key) || 0,
    }))

    return res.status(200).json({ points })
  } catch (err: any) {
    console.error('GET /admin/analytics/users error:', err)
    return res.status(500).json({ error: 'Failed to fetch user analytics' })
  }
})

router.get('/analytics/dispute-rate', async (req: any, res: any) => {
  try {
    const { period, from, to } = req.query as Record<string, string>
    const range = getPeriodRange(period, from, to)
    const buckets = buildBucketSeries(range.start, range.end, range.bucket)

    const [projectsRes, disputesRes] = await Promise.all([
      supabase
        .from('projects')
        .select('created_at')
        .gte('created_at', range.start.toISOString())
        .lte('created_at', range.end.toISOString()),
      supabase
        .from('disputes')
        .select('created_at')
        .gte('created_at', range.start.toISOString())
        .lte('created_at', range.end.toISOString()),
    ])

    const projectMap = new Map<string, number>()
    const disputeMap = new Map<string, number>()

    for (const row of projectsRes.data || []) {
      const key = getBucketKey((row as any).created_at, range.bucket)
      if (!key) continue
      projectMap.set(key, (projectMap.get(key) || 0) + 1)
    }

    for (const row of disputesRes.data || []) {
      const key = getBucketKey((row as any).created_at, range.bucket)
      if (!key) continue
      disputeMap.set(key, (disputeMap.get(key) || 0) + 1)
    }

    const points = buckets.map((bucket) => {
      const projectCount = projectMap.get(bucket.key) || 0
      const disputeCount = disputeMap.get(bucket.key) || 0
      return {
        label: bucket.label,
        dispute_rate: projectCount === 0 ? 0 : Number(((disputeCount / projectCount) * 100).toFixed(2)),
      }
    })

    return res.status(200).json({ points })
  } catch (err: any) {
    console.error('GET /admin/analytics/dispute-rate error:', err)
    return res.status(500).json({ error: 'Failed to fetch dispute-rate analytics' })
  }
})

router.get('/analytics/top-cities', async (req: any, res: any) => {
  try {
    const [{ data: projects }, { data: contractors }] = await Promise.all([
      supabase.from('projects').select('city'),
      supabase.from('users').select('city').eq('role', 'contractor'),
    ])

    const byCity = new Map<string, { city: string; projects: number; contractors: number }>()

    for (const row of projects || []) {
      const city = String((row as any).city || '').trim()
      if (!city) continue
      if (!byCity.has(city)) byCity.set(city, { city, projects: 0, contractors: 0 })
      byCity.get(city)!.projects += 1
    }

    for (const row of contractors || []) {
      const city = String((row as any).city || '').trim()
      if (!city) continue
      if (!byCity.has(city)) byCity.set(city, { city, projects: 0, contractors: 0 })
      byCity.get(city)!.contractors += 1
    }

    const cities = Array.from(byCity.values())
      .sort((a, b) => (b.projects + b.contractors) - (a.projects + a.contractors))
      .slice(0, 12)

    return res.status(200).json({ cities })
  } catch (err: any) {
    console.error('GET /admin/analytics/top-cities error:', err)
    return res.status(500).json({ error: 'Failed to fetch top cities analytics' })
  }
})

router.post('/notifications/broadcast', async (req: any, res: any) => {
  try {
    const title = String(req.body?.title || '').trim()
    const message = String(req.body?.message || '').trim()
    const type = String(req.body?.type || 'system').trim().toLowerCase()
    const actionUrl = req.body?.action_url ? String(req.body.action_url) : null
    const targetRaw = String(req.body?.target || 'all_users').trim().toLowerCase()
    const specificUserId = req.body?.user_id ? String(req.body.user_id) : null

    if (!title || !message) {
      return res.status(400).json({ error: 'title and message are required' })
    }

    let recipients: Array<{ id: string }> = []
    if (targetRaw === 'specific_user') {
      if (!specificUserId) return res.status(400).json({ error: 'user_id is required for specific_user target' })
      recipients = [{ id: specificUserId }]
    } else {
      let usersQuery = supabase.from('users').select('id').eq('is_active', true)

      if (targetRaw === 'all_builders' || targetRaw === 'builders') usersQuery = usersQuery.eq('role', 'builder')
      else if (targetRaw === 'all_contractors' || targetRaw === 'contractors') usersQuery = usersQuery.eq('role', 'contractor')
      else usersQuery = usersQuery.in('role', ['builder', 'contractor'])

      const { data: usersData, error: usersError } = await usersQuery
      if (usersError) return res.status(500).json({ error: 'Failed to resolve recipients' })
      recipients = (usersData || []) as Array<{ id: string }>
    }

    if (recipients.length > 0) {
      await supabase.from('notifications').insert(
        recipients.map((recipient) => ({
          user_id: recipient.id,
          title,
          message,
          type: ['payment', 'milestone', 'dispute', 'system'].includes(type) ? type : 'system',
          action_url: actionUrl,
          is_read: false,
        })),
      )
    }

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'ADMIN_BROADCAST',
      target_type: 'notification',
      target_id: null,
      details: { title, target: targetRaw, recipients: recipients.length, type, action_url: actionUrl },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, recipients: recipients.length })
  } catch (err: any) {
    console.error('POST /admin/notifications/broadcast error:', err)
    return res.status(500).json({ error: 'Failed to send notifications broadcast' })
  }
})

router.post('/settings', async (req: any, res: any) => {
  try {
    const key = String(req.body?.key || '').trim()
    const rawValue = req.body?.value
    if (!key) return res.status(400).json({ error: 'key is required' })

    const value = typeof rawValue === 'string' ? rawValue : JSON.stringify(rawValue)
    const now = new Date().toISOString()

    const { error } = await supabase
      .from('platform_settings')
      .upsert(
        {
          key,
          value,
          updated_by: req.adminUser?.id || null,
          updated_at: now,
        },
        { onConflict: 'key' },
      )

    if (error) return res.status(500).json({ error: 'Failed to update platform setting' })

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'UPDATE_PLATFORM_SETTING',
      target_type: 'settings',
      target_id: key,
      details: { key, value: rawValue },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, key, value: rawValue })
  } catch (err: any) {
    console.error('POST /admin/settings error:', err)
    return res.status(500).json({ error: 'Failed to update platform setting' })
  }
})

router.post('/add-admin', async (req: any, res: any) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase()
    if (!email) return res.status(400).json({ error: 'email is required' })

    const { data: userRow, error: userError } = await supabase
      .from('users')
      .select('id, clerk_id, full_name, email')
      .eq('email', email)
      .single()

    if (userError || !userRow) return res.status(404).json({ error: 'User not found' })

    await supabase
      .from('users')
      .update({ role: 'admin', updated_at: new Date().toISOString() })
      .eq('id', userRow.id)

    await supabase.from('admin_users').upsert(
      {
        clerk_id: userRow.clerk_id,
        email: userRow.email,
        name: userRow.full_name,
        role: 'super_admin',
        is_active: true,
        last_login: new Date().toISOString(),
      },
      { onConflict: 'clerk_id' },
    )

    if (userRow.clerk_id) {
      try {
        const clerkUser = await clerkClient.users.getUser(userRow.clerk_id)
        await clerkClient.users.updateUser(userRow.clerk_id, {
          publicMetadata: { ...(clerkUser.publicMetadata || {}), role: 'admin' },
          unsafeMetadata: { ...(clerkUser.unsafeMetadata || {}), role: 'admin' },
        })
      } catch (clerkErr) {
        console.error('POST /admin/add-admin Clerk metadata sync failed:', clerkErr)
      }
    }

    await logAudit({
      actor_id: req.adminUser?.app_user_id || req.adminUser?.id || null,
      actor_role: 'admin',
      action: 'ADD_ADMIN',
      target_type: 'user',
      target_id: userRow.id,
      details: { email },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(200).json({ success: true, user_id: userRow.id })
  } catch (err: any) {
    console.error('POST /admin/add-admin error:', err)
    return res.status(500).json({ error: 'Failed to add admin' })
  }
})

export default router
