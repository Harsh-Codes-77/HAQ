import { Router } from 'express'
import { clerkClient } from '@clerk/clerk-sdk-node'
import { supabase } from '../services/supabase.js'
import { requireAdmin } from '../middleware/adminMiddleware.js'
import { logAdminAction } from '../services/auditLogger.js'
import { syncAndGetUser } from '../services/user.service.js'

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

const RESOLVED_DISPUTE_STATUSES = ['resolved_builder', 'resolved_contractor']

const isMissingRelationError = (error: any) => {
  return error?.code === '42P01' || /relation .* does not exist/i.test(String(error?.message || ''))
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

// POST /api/admin/bootstrap-admin
// Allows first-admin bootstrap or guarded admin promotion.
router.post('/bootstrap-admin', async (req: any, res: any) => {
  try {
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
    const { role, status, search, page = '1', limit = '20' } = req.query
    const offset = (parseInt(page) - 1) * parseInt(limit)

    let query = supabase
      .from('users')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1)

    if (role && role !== 'all') {
      query = query.eq('role', role)
    }

    if (status === 'active') {
      query = query.eq('is_active', true)
    } else if (status === 'banned') {
      query = query.eq('is_active', false)
    }

    if (search) {
      query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`)
    }

    // Exclude admin users from the list
    query = query.neq('role', 'admin')

    const { data, error, count } = await query

    if (error) {
      console.error('Error fetching users:', error)
      return res.status(500).json({ error: 'Failed to fetch users' })
    }

    return res.status(200).json({ users: data, total: count })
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

    const { data, error } = await supabase
      .from('users')
      .update({ is_active: false })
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

    return res.status(200).json({ success: true, user: data[0] })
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
      .update({ is_active: true })
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error unbanning user:', error)
      return res.status(500).json({ error: 'Failed to unban user' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'User not found' })
    }

    return res.status(200).json({ success: true, user: data[0] })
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
    const { status, search, page = '1', limit = '20', builder_id, contractor_id } = req.query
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

    return res.status(200).json({ projects: data, total: count })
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
        *,
        project:project_id (id, title),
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

    return res.status(200).json({ disputes: data, total: count })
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
    const { resolution, notes } = req.body

    if (!resolution || !['resolved_builder', 'resolved_contractor'].includes(resolution)) {
      return res.status(400).json({ error: 'Invalid resolution. Must be resolved_builder or resolved_contractor' })
    }

    const { data, error } = await supabase
      .from('disputes')
      .update({
        status: resolution,
        resolution_notes: notes || '',
        resolved_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error resolving dispute:', error)
      return res.status(500).json({ error: 'Failed to resolve dispute' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Dispute not found' })
    }

    return res.status(200).json({ success: true, dispute: data[0] })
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
    const { resource_type, target_id, limit = '100' } = req.query
    const parsedLimit = Number.parseInt(String(limit), 10)
    const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 500) : 100

    let query = supabase
      .from('audit_log')
      .select(`
        id,
        admin_id,
        action_type,
        target_type,
        target_id,
        new_value,
        ip_address,
        created_at,
        admin_users:admin_id (name, role)
      `)
      .order('created_at', { ascending: false })
      .limit(safeLimit)

    if (resource_type && resource_type !== 'all') {
      query = query.eq('target_type', resource_type)
    }

    if (target_id) {
      query = query.eq('target_id', target_id)
    }

    const { data, error } = await query

    if (error) {
       console.error('Audit log fetch error:', error)
       return res.status(500).json({ error: 'Failed to fetch audit logs' })
    }

    const mapped = (data || []).map((log: any) => ({
      id: log.id,
      admin_id: log.admin_id,
      admin_name: log.admin_users?.name || 'Unknown',
      admin_role: log.admin_users?.role || 'admin',
      action: log.action_type,
      resource_type: log.target_type,
      resource_id: log.target_id,
      details: log.new_value || {},
      ip_address: log.ip_address || 'unknown',
      created_at: log.created_at
    }))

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
        new_value,
        created_at,
        admin_users:admin_id (name)
      `)
      .eq('action_type', 'ADMIN_BROADCAST')
      .order('created_at', { ascending: false })
      .limit(100)

    if (error) {
      console.error('Notifications history fetch error:', error)
      return res.status(500).json({ error: 'Failed to fetch notification logs' })
    }

    const logs = (data || []).map((row: any) => ({
      id: row.id,
      title: row.new_value?.title || 'Untitled broadcast',
      message: row.new_value?.message || '',
      target_audience: row.new_value?.target_audience || 'all',
      type: row.new_value?.type || 'info',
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

export default router
