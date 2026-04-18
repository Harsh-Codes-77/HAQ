import { Router, type NextFunction, type Request, type Response } from 'express'
import { z } from 'zod'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'
import { logAudit } from '../services/audit.service.js'
import { notifyMatchingContractors } from '../services/bid-notification.service.js'

const router = Router()

type AuthedRequest = Request & { clerkUserId?: string }

const getAuth = (req: Request) => ({
  userId: req.headers.authorization?.split(' ')[1] || null,
})

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
}

const createProjectSchema = z.object({
  title: z.string().min(5).max(100),
  description: z.string().min(50).max(2000),
  project_type: z.enum(['residential', 'commercial', 'industrial', 'renovation']),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().optional(),
  site_address: z.string().optional(),
  start_date: z.string(),
  end_date: z.string(),
  total_amount: z.number().min(100000).max(100000000),
  special_requirements: z.string().optional(),
  bidding_enabled: z.boolean().default(true),
  bid_deadline_days: z.number().int().min(1).max(90).nullable().optional(),
  minimum_bid_amount: z.number().min(0).nullable().optional(),
  requirements: z.object({
    specializations: z.array(z.string()),
    min_rating: z.string(),
    min_projects: z.string(),
    gst_required: z.boolean(),
    bocw_required: z.boolean(),
    insurance_required: z.boolean(),
    note_to_contractors: z.string().optional(),
    visibility: z.enum(['public', 'private']),
  }),
  milestones: z
    .array(
      z.object({
        title: z.string().min(3),
        amount: z.number().min(1),
        deadline: z.string(),
        description: z.string().optional(),
        sequence_order: z.number(),
      }),
    )
    .min(1)
    .max(10),
})

const isMissingRelationError = (error: any) => {
  return error?.code === '42P01' || /relation .* does not exist/i.test(String(error?.message || ''))
}

const deriveAssignedProjectStatus = (currentStatus: string, escrowAmount: unknown) => {
  if (currentStatus !== 'open') return currentStatus
  return Number(escrowAmount || 0) > 0 ? 'funded' : 'open'
}

router.get('/projects/my', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const clerkUserId = req.clerkUserId!
    const dbUser = await syncAndGetUser(clerkUserId)

    const {
      search = '',
      status = 'all',
      type = 'all',
      sort = 'newest',
      page = '1',
      limit = '12',
    } = req.query as Record<string, string>

    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12))
    const offset = (pageNum - 1) * limitNum

    let query = supabase
      .from('projects')
      .select(
        `
        id,
        title,
        description,
        project_type,
        city,
        state,
        status,
        total_amount,
        escrow_amount,
        start_date,
        end_date,
        created_at,
        updated_at,
        visibility,
        contractor_id,
        contractor:users!projects_contractor_id_fkey (
          id,
          full_name,
          rating,
          profile_photo_url
        ),
        milestones (
          id,
          status,
          amount
        )
      `,
        { count: 'exact' },
      )
      .eq('builder_id', dbUser.id)

    if (search && search.trim()) {
      query = query.ilike('title', `%${search.trim()}%`)
    }

    if (status && status !== 'all') {
      const statusFilters = String(status)
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)

      if (statusFilters.length === 1) {
        query = query.eq('status', statusFilters[0])
      } else if (statusFilters.length > 1) {
        query = query.in('status', statusFilters)
      }
    }

    if (type && type !== 'all') {
      query = query.eq('project_type', type)
    }

    switch (sort) {
      case 'oldest':
        query = query.order('created_at', { ascending: true })
        break
      case 'budget_high':
        query = query.order('total_amount', { ascending: false })
        break
      case 'deadline_near':
        query = query.order('end_date', { ascending: true, nullsFirst: false })
        break
      default:
        query = query.order('created_at', { ascending: false })
    }

    query = query.range(offset, offset + limitNum - 1)

    const { data: projects, count, error } = await query

    if (error) {
      console.error('Projects fetch error:', error)
      return res.status(500).json({ error: 'Failed to fetch projects' })
    }

    const transformed = (projects || []).map((p: any) => {
      const milestones = p.milestones || []
      const totalMilestones = milestones.length
      const completedMilestones = milestones.filter((m: any) => m.status === 'paid' || m.status === 'approved').length
      const pendingMilestones = milestones.filter((m: any) => m.status === 'submitted').length

      return {
        id: p.id,
        title: p.title,
        description: p.description,
        project_type: p.project_type,
        city: p.city,
        state: p.state,
        status: p.status,
        total_amount: p.total_amount,
        escrow_amount: p.escrow_amount || 0,
        start_date: p.start_date,
        end_date: p.end_date,
        created_at: p.created_at,
        updated_at: p.updated_at,
        contractor_id: p.contractor_id,
        contractor_name: (p.contractor as any)?.full_name || null,
        contractor_rating: (p.contractor as any)?.rating || null,
        contractor_photo: (p.contractor as any)?.profile_photo_url || null,
        total_milestones: totalMilestones,
        completed_milestones: completedMilestones,
        pending_milestones: pendingMilestones,
      }
    })

    return res.json({
      projects: transformed,
      total: count || 0,
      page: pageNum,
      total_pages: Math.ceil((count || 0) / limitNum),
    })
  } catch (err: any) {
    console.error('GET /api/projects/my error:', err)
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.post('/projects', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = createProjectSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Validation failed', fieldErrors: parsed.error.flatten().fieldErrors })
  }

  const {
    title,
    description,
    project_type,
    city,
    state,
    pincode,
    site_address,
    start_date,
    end_date,
    total_amount,
    special_requirements,
    bidding_enabled,
    bid_deadline_days,
    minimum_bid_amount,
    requirements,
    milestones,
  } = parsed.data

  const effectiveBiddingEnabled = bidding_enabled ?? true
  const effectiveVisibility = effectiveBiddingEnabled ? 'public' : requirements.visibility
  const normalizedRequirements = {
    ...requirements,
    visibility: effectiveVisibility,
  }

  try {
    const clerkUserId = req.clerkUserId!
    const dbUser = await syncAndGetUser(clerkUserId)

    console.log('Clerk ID:', clerkUserId)
    console.log('DB User found:', dbUser)
    console.log('Setting builder_id to:', dbUser?.id)

    const milestonesTotal = milestones.reduce((sum, milestone) => sum + Number(milestone.amount || 0), 0)
    if (Math.abs(milestonesTotal - total_amount) > 1) {
      return res.status(400).json({ error: 'Milestone amounts must equal total project budget' })
    }

    const startTs = new Date(start_date).getTime()
    const endTs = new Date(end_date).getTime()
    if (!Number.isFinite(startTs) || !Number.isFinite(endTs) || startTs > endTs) {
      return res.status(400).json({ error: 'Invalid project timeline' })
    }

    for (const milestone of milestones) {
      const deadlineTs = new Date(milestone.deadline).getTime()
      if (!Number.isFinite(deadlineTs) || deadlineTs < startTs || deadlineTs > endTs) {
        return res.status(400).json({ error: 'Milestone deadlines must be within project date range' })
      }
    }

    const recentDuplicateThresholdMs = 10 * 60 * 1000
    const recentDuplicateCutoffIso = new Date(Date.now() - recentDuplicateThresholdMs).toISOString()

    const { data: recentDuplicate } = await supabase
      .from('projects')
      .select('id, created_at')
      .eq('builder_id', dbUser.id)
      .eq('status', 'open')
      .is('contractor_id', null)
      .ilike('title', title.trim())
      .eq('project_type', project_type)
      .ilike('city', city.trim())
      .ilike('state', state.trim())
      .eq('total_amount', total_amount)
      .gte('created_at', recentDuplicateCutoffIso)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (recentDuplicate?.id) {
      return res.status(409).json({
        error: 'A similar project was just posted. Please check your project list instead of posting again.',
        project_id: recentDuplicate.id,
      })
    }

    if (minimum_bid_amount !== null && minimum_bid_amount !== undefined && minimum_bid_amount > total_amount) {
      return res.status(400).json({ error: 'Minimum bid amount cannot exceed project budget' })
    }

    let bid_deadline: string | null = null
    if (effectiveBiddingEnabled && bid_deadline_days) {
      const computedDeadline = new Date()
      computedDeadline.setDate(computedDeadline.getDate() + bid_deadline_days)
      bid_deadline = computedDeadline.toISOString()
    }

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .insert({
        title,
        description,
        project_type,
        city,
        state,
        pincode: pincode || null,
        site_address: site_address || null,
        start_date,
        end_date,
        total_amount,
        special_requirements: special_requirements || null,
        requirements: normalizedRequirements,
        visibility: effectiveVisibility,
        note_to_contractors: normalizedRequirements.note_to_contractors || null,
        builder_id: dbUser.id,
        status: 'open',
        escrow_amount: 0,
        bidding_enabled: effectiveBiddingEnabled,
        bid_deadline,
        minimum_bid_amount: effectiveBiddingEnabled ? (minimum_bid_amount ?? null) : null,
      })
      .select('id, title')
      .single()

    if (projectError || !project) {
      return res.status(500).json({ error: 'Failed to create project. Please try again.' })
    }

    const milestoneRows = milestones.map((milestone, index) => ({
      project_id: project.id,
      title: milestone.title,
      amount: milestone.amount,
      deadline: milestone.deadline,
      description: milestone.description || null,
      sequence_order: milestone.sequence_order || index + 1,
      status: 'pending',
    }))

    const { error: milestoneError } = await supabase.from('milestones').insert(milestoneRows)
    if (milestoneError) {
      return res.status(500).json({ error: 'Failed to create project. Please try again.' })
    }

    await supabase.from('notifications').insert({
      user_id: dbUser.id,
      title: 'Project Posted Successfully',
      message: effectiveBiddingEnabled
        ? `Your project "${title}" is live for bidding${bid_deadline ? ` until ${new Date(bid_deadline).toLocaleDateString('en-IN')}` : ''}. Matching contractors will be notified.`
        : `Your project "${title}" is live in invite-only mode. You can now invite specific contractors manually.`,
      type: 'system',
      action_url: `/builder/projects/${project.id}`,
    })

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: 'builder',
        action: 'PROJECT_CREATED',
        target_type: 'project',
        target_id: project.id,
        details: { title: project.title, total_amount, project_type, city },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
    }

    if (effectiveBiddingEnabled) {
      void notifyMatchingContractors(project.id, dbUser)
        .then((count) => {
          console.log(`[BID] ${count} contractors notified`)
        })
        .catch((notifyErr: any) => {
          console.error('[BID]', notifyErr?.message || notifyErr)
        })
    }

    return res.status(201).json({ project_id: project.id, status: 'open', title: project.title })
  } catch (err: any) {
    console.error('POST /api/projects error:', err)
    return res.status(500).json({ error: err.message || 'Failed to create project. Please try again.' })
  }
})

router.get('/projects/:id', requireAuth, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  if (req.params.id === 'public') {
    return next()
  }

  try {
    const clerkUserId = req.clerkUserId!
    const dbUser = await syncAndGetUser(clerkUserId)
    const { id } = req.params

    const { data: project, error } = await supabase
      .from('projects')
      .select(
        `
        *,
        contractor:users!projects_contractor_id_fkey (
          id, full_name, rating, profile_photo_url, city, gst_number, aadhaar_verified, total_reviews
        ),
        milestones (
          id, title, amount, status, sequence_order,
          deadline, description, proof_url,
          proof_description, submitted_at, paid_at
        )
      `,
      )
      .eq('id', id)
      .eq('builder_id', dbUser.id)
      .single()

    if (error || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const milestones = (project.milestones || []).sort((a: any, b: any) => (a.sequence_order || 0) - (b.sequence_order || 0))
    const totalReleased = milestones
      .filter((m: any) => m.status === 'paid')
      .reduce((sum: number, m: any) => sum + Number(m.amount || 0), 0)

    return res.json({
      ...project,
      milestones,
      total_released: totalReleased,
      total_milestones: milestones.length,
      completed_milestones: milestones.filter((m: any) => m.status === 'paid').length,
      pending_milestones: milestones.filter((m: any) => m.status === 'submitted').length,
      contractor_name: (project.contractor as any)?.full_name || null,
      contractor_rating: (project.contractor as any)?.rating || null,
    })
  } catch (err: any) {
    console.error('GET /api/projects/:id error:', err)
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

// PUT /api/projects/:id/close-bidding — builder closes bidding without selecting a bid
router.put('/projects/:id/close-bidding', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    if (dbUser.role !== 'builder' && dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Only builders or admins can close bidding' })
    }

    let projectQuery = supabase
      .from('projects')
      .select('id, title, builder_id, status, bidding_enabled, bidding_closed_at, winning_bid_id')
      .eq('id', id)

    if (dbUser.role !== 'admin') {
      projectQuery = projectQuery.eq('builder_id', dbUser.id)
    }

    const { data: project, error: projectError } = await projectQuery.single()
    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    if (project.status !== 'open') {
      return res.status(400).json({ error: 'Only open projects can close bidding' })
    }

    if (project.bidding_enabled === false) {
      return res.status(400).json({ error: 'Bidding is not enabled for this project' })
    }

    if (project.winning_bid_id) {
      return res.status(409).json({
        error: 'A bid has already been accepted for this project',
        winning_bid_id: project.winning_bid_id,
      })
    }

    if (project.bidding_closed_at) {
      return res.status(400).json({ error: 'Bidding is already closed for this project' })
    }

    const { data: activeBids, error: activeBidsError } = await supabase
      .from('project_bids')
      .select('id, contractor_id')
      .eq('project_id', id)
      .eq('status', 'active')

    if (activeBidsError) throw activeBidsError

    const activeBidCount = activeBids?.length || 0
    if (activeBidCount === 0) {
      return res.status(400).json({ error: 'No active bids found for this project' })
    }

    const nowIso = new Date().toISOString()

    const { error: expireBidsError } = await supabase
      .from('project_bids')
      .update({ status: 'expired', updated_at: nowIso })
      .eq('project_id', id)
      .eq('status', 'active')

    if (expireBidsError) throw expireBidsError

    const { error: closeProjectError } = await supabase
      .from('projects')
      .update({ bidding_closed_at: nowIso, updated_at: nowIso })
      .eq('id', id)

    if (closeProjectError) throw closeProjectError

    const bidderIds = Array.from(
      new Set((activeBids || []).map((row: any) => String(row.contractor_id || '')).filter(Boolean)),
    )

    if (bidderIds.length > 0) {
      const bidderNotifications = bidderIds.map((bidderId) => ({
        user_id: bidderId,
        title: 'DROITS: Bidding closed for project',
        message: `Bidding for "${project.title}" was closed by the builder. Your bid has been marked as expired.`,
        type: 'system' as const,
        action_url: '/contractor/bids',
      }))

      const { error: bidderNotificationError } = await supabase.from('notifications').insert(bidderNotifications)
      if (bidderNotificationError) {
        console.error('Close bidding bidder notification error:', bidderNotificationError)
      }
    }

    const { error: builderNotificationError } = await supabase.from('notifications').insert({
      user_id: project.builder_id,
      title: 'DROITS: Bidding closed',
      message: 'Bidding closed. You can reopen or assign contractor manually.',
      type: 'system',
      action_url: `/builder/projects/${id}`,
    })

    if (builderNotificationError) {
      console.error('Close bidding builder notification error:', builderNotificationError)
    }

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: dbUser.role,
        action: 'BIDDING_CLOSED_WITHOUT_SELECTION',
        target_type: 'project',
        target_id: String(id),
        details: { expired_bids: activeBidCount },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
    }

    return res.json({
      success: true,
      message: 'Bidding closed successfully. All active bids were marked as expired.',
      expired_bids: activeBidCount,
      bidding_closed_at: nowIso,
    })
  } catch (err: any) {
    console.error('PUT /api/projects/:id/close-bidding error:', err)
    return res.status(500).json({ error: err.message || 'Failed to close bidding' })
  }
})

router.put('/projects/:id/notes', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const clerkUserId = req.clerkUserId!
    const dbUser = await syncAndGetUser(clerkUserId)
    const { id } = req.params
    const { notes } = req.body || {}

    const { error } = await supabase
      .from('projects')
      .update({ builder_notes: String(notes || '') })
      .eq('id', id)
      .eq('builder_id', dbUser.id)

    if (error) return res.status(500).json({ error: error.message })
    return res.json({ success: true })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

// PUT /api/projects/:id/assign — builder assigns a contractor
router.put('/projects/:id/assign', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id: projectId } = req.params
    const { contractor_id, invitation_id, application_id } = req.body || {}

    const assignmentSourceCount = [contractor_id, invitation_id, application_id].filter(Boolean).length
    if (assignmentSourceCount !== 1) {
      return res.status(400).json({
        error: 'Provide exactly one of contractor_id, invitation_id, or application_id',
      })
    }

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, status, builder_id, contractor_id, escrow_amount')
      .eq('id', projectId)
      .eq('builder_id', dbUser.id)
      .single()

    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    if (['completed', 'cancelled'].includes(project.status)) {
      return res.status(400).json({ error: `Cannot assign contractor for project in status: ${project.status}` })
    }

    let contractorId: string | null = null

    if (contractor_id) {
      contractorId = String(contractor_id)
    }

    if (invitation_id) {
      const { data: invitation, error: invitationError } = await supabase
        .from('contractor_invitations')
        .select('id, contractor_id, status')
        .eq('id', invitation_id)
        .eq('project_id', projectId)
        .eq('builder_id', dbUser.id)
        .single()

      if (invitationError || !invitation) {
        return res.status(404).json({ error: 'Invitation not found' })
      }

      if (!['pending', 'accepted'].includes(String(invitation.status || ''))) {
        return res.status(400).json({ error: 'Only pending or accepted invitations can be assigned' })
      }

      contractorId = invitation.contractor_id
    }

    if (application_id) {
      const { data: application, error: applicationError } = await supabase
        .from('contractor_applications')
        .select('id, contractor_id, status')
        .eq('id', application_id)
        .eq('project_id', projectId)
        .single()

      if (applicationError || !application) {
        return res.status(404).json({ error: 'Application not found' })
      }

      if (['rejected', 'withdrawn'].includes(String(application.status || ''))) {
        return res.status(400).json({ error: `Cannot assign from ${application.status} application` })
      }

      contractorId = application.contractor_id
    }

    if (!contractorId) {
      return res.status(400).json({ error: 'Could not resolve contractor for assignment' })
    }

    const { data: contractor, error: contractorError } = await supabase
      .from('users')
      .select('id, role, is_active, full_name')
      .eq('id', contractorId)
      .eq('role', 'contractor')
      .eq('is_active', true)
      .single()

    if (contractorError || !contractor) {
      return res.status(404).json({ error: 'Contractor not found or inactive' })
    }

    if (project.contractor_id && project.contractor_id !== contractor.id) {
      return res.status(409).json({ error: 'Project is already assigned to another contractor' })
    }

    const nowIso = new Date().toISOString()
    const nextStatus = deriveAssignedProjectStatus(project.status, project.escrow_amount)

    const { data: updatedProject, error: updateError } = await supabase
      .from('projects')
      .update({
        contractor_id: contractor.id,
        status: nextStatus,
        updated_at: nowIso,
      })
      .eq('id', projectId)
      .eq('builder_id', dbUser.id)
      .select('id, title, status, contractor_id')
      .single()

    if (updateError || !updatedProject) {
      return res.status(500).json({ error: 'Failed to assign contractor' })
    }

    const { error: invitationAcceptError } = await supabase
      .from('contractor_invitations')
      .update({ status: 'accepted', updated_at: nowIso })
      .eq('project_id', projectId)
      .eq('builder_id', dbUser.id)
      .eq('contractor_id', contractor.id)
      .in('status', ['pending', 'accepted'])

    if (invitationAcceptError && !isMissingRelationError(invitationAcceptError)) {
      console.error('Assignment invitation accept sync error:', invitationAcceptError)
    }

    const { error: invitationDeclineError } = await supabase
      .from('contractor_invitations')
      .update({ status: 'declined', updated_at: nowIso })
      .eq('project_id', projectId)
      .eq('builder_id', dbUser.id)
      .eq('status', 'pending')
      .neq('contractor_id', contractor.id)

    if (invitationDeclineError && !isMissingRelationError(invitationDeclineError)) {
      console.error('Assignment invitation decline sync error:', invitationDeclineError)
    }

    const { error: applicationAcceptError } = await supabase
      .from('contractor_applications')
      .update({ status: 'accepted', updated_at: nowIso })
      .eq('project_id', projectId)
      .eq('contractor_id', contractor.id)
      .in('status', ['pending', 'accepted'])

    if (applicationAcceptError && !isMissingRelationError(applicationAcceptError)) {
      console.error('Assignment application accept sync error:', applicationAcceptError)
    }

    const { error: applicationRejectError } = await supabase
      .from('contractor_applications')
      .update({ status: 'rejected', updated_at: nowIso })
      .eq('project_id', projectId)
      .eq('status', 'pending')
      .neq('contractor_id', contractor.id)

    if (applicationRejectError && !isMissingRelationError(applicationRejectError)) {
      console.error('Assignment application reject sync error:', applicationRejectError)
    }

    const notifications = [
      {
        user_id: contractor.id,
        title: 'Project Assigned ',
        message: `You have been assigned to "${project.title}".`,
        type: 'system',
        action_url: `/contractor/projects/${projectId}`,
        is_read: false,
      },
      {
        user_id: dbUser.id,
        title: 'Contractor Assigned',
        message: `${contractor.full_name} is now assigned to "${project.title}".`,
        type: 'system',
        action_url: `/builder/projects/${projectId}`,
        is_read: false,
      },
    ]

    const { error: notificationError } = await supabase.from('notifications').insert(notifications)
    if (notificationError) {
      console.error('Assignment notification error:', notificationError)
    }

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: 'builder',
        action: 'CONTRACTOR_ASSIGNED',
        target_type: 'project',
        target_id: String(projectId),
        details: { contractor_id: contractor.id, status: nextStatus },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
    }

    return res.json({
      success: true,
      project_id: updatedProject.id,
      contractor_id: updatedProject.contractor_id,
      status: updatedProject.status,
    })
  } catch (err: any) {
    console.error('PUT /api/projects/:id/assign error:', err)
    return res.status(500).json({ error: err.message || 'Failed to assign contractor' })
  }
})

// GET /api/projects/public — contractor browses open projects
router.get('/projects/public', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const {
      search = '', city = 'all', type = 'all',
      budget_range = 'all', sort = 'newest', page = '1', limit = '12'
    } = req.query as Record<string, string>

    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12))
    const offset = (pageNum - 1) * limitNum

    let query = supabase
      .from('projects')
      .select(`
        id, title, description, project_type, city, state, total_amount,
        start_date, end_date, created_at, visibility, requirements, note_to_contractors,
        total_bids, lowest_bid, highest_bid, bid_deadline, bidding_closed_at, bidding_enabled, minimum_bid_amount,
        builder:users!builder_id(id, full_name, city),
        milestones(id, title, amount)
      `, { count: 'exact' })
      .eq('status', 'open')
      .eq('bidding_enabled', true)
      .is('bidding_closed_at', null)
      .is('contractor_id', null)
      .or('visibility.eq.public,visibility.is.null')
      .not('requirements->>visibility', 'eq', 'private')

    if (search && search.trim()) {
      query = query.or(`title.ilike.%${search.trim()}%,city.ilike.%${search.trim()}%`)
    }
    if (city && city !== 'all') query = query.ilike('city', `%${city}%`)
    if (type && type !== 'all') query = query.eq('project_type', type)
    if (budget_range === 'under5') query = query.lt('total_amount', 500000)
    else if (budget_range === '5to20') query = query.gte('total_amount', 500000).lt('total_amount', 2000000)
    else if (budget_range === '20to1cr') query = query.gte('total_amount', 2000000).lt('total_amount', 10000000)
    else if (budget_range === 'over1cr') query = query.gte('total_amount', 10000000)

    switch (sort) {
      case 'budget_high': query = query.order('total_amount', { ascending: false }); break
      case 'deadline': query = query.order('end_date', { ascending: true, nullsFirst: false }); break
      default: query = query.order('created_at', { ascending: false })
    }

    query = query.range(offset, offset + limitNum - 1)

    const { data: projects, count, error } = await query
    if (error) throw error

    // Check which ones the contractor already applied to
    const projectIds = (projects || []).map((p: any) => p.id)
    let appliedMap: Record<string, string> = {}
    let myBidMap: Record<string, { id: string; bid_amount: number; status: string; created_at: string }> = {}
    let liveBidStatsMap: Record<string, { total_bids: number; lowest_bid: number | null; highest_bid: number | null }> = {}

    if (projectIds.length > 0) {
      const { data: liveBids } = await supabase
        .from('project_bids')
        .select('project_id, bid_amount, status')
        .in('project_id', projectIds)
        .in('status', ['active', 'accepted'])

      for (const row of liveBids || []) {
        const projectId = String(row.project_id || '')
        if (!projectId) continue

        const amount = Number(row.bid_amount || 0)
        if (!liveBidStatsMap[projectId]) {
          liveBidStatsMap[projectId] = {
            total_bids: 0,
            lowest_bid: Number.isFinite(amount) && amount > 0 ? amount : null,
            highest_bid: Number.isFinite(amount) && amount > 0 ? amount : null,
          }
        }

        liveBidStatsMap[projectId].total_bids += 1

        if (Number.isFinite(amount) && amount > 0) {
          const current = liveBidStatsMap[projectId]
          current.lowest_bid = current.lowest_bid === null ? amount : Math.min(current.lowest_bid, amount)
          current.highest_bid = current.highest_bid === null ? amount : Math.max(current.highest_bid, amount)
        }
      }

      const { data: apps } = await supabase
        .from('contractor_applications')
        .select('project_id, status')
        .eq('contractor_id', dbUser.id)
        .in('project_id', projectIds)
      for (const app of apps || []) appliedMap[app.project_id] = app.status

      const { data: myBids } = await supabase
        .from('project_bids')
        .select('id, project_id, bid_amount, status, created_at')
        .eq('contractor_id', dbUser.id)
        .in('project_id', projectIds)

      for (const bid of myBids || []) {
        myBidMap[bid.project_id] = {
          id: bid.id,
          bid_amount: Number(bid.bid_amount || 0),
          status: String(bid.status || 'active'),
          created_at: String(bid.created_at || ''),
        }
      }
    }

    const transformed = (projects || []).map((p: any) => {
      const ms = Array.isArray(p.milestones) ? p.milestones : []
      const daysSincePost = Math.floor((Date.now() - new Date(p.created_at).getTime()) / (1000 * 60 * 60 * 24))
      return {
        id: p.id,
        title: p.title,
        description: p.description,
        project_type: p.project_type,
        city: p.city,
        state: p.state,
        total_amount: p.total_amount,
        start_date: p.start_date,
        end_date: p.end_date,
        created_at: p.created_at,
        days_since_posted: daysSincePost,
        requirements: p.requirements,
        note_to_contractors: p.note_to_contractors,
        builder_name: p.builder?.full_name ? String(p.builder.full_name).split(' ')[0] : 'Builder',
        builder_city: p.builder?.city,
        milestone_count: ms.length,
        milestone_previews: ms.slice(0, 2).map((m: any) => m.title),
        has_applied: !!appliedMap[p.id],
        application_status: appliedMap[p.id] || null,
        total_bids: Number(liveBidStatsMap[p.id]?.total_bids ?? p.total_bids ?? 0),
        lowest_bid: liveBidStatsMap[p.id]?.lowest_bid ?? p.lowest_bid,
        highest_bid: liveBidStatsMap[p.id]?.highest_bid ?? p.highest_bid,
        bid_deadline: p.bid_deadline,
        bidding_closed_at: p.bidding_closed_at,
        bidding_enabled: p.bidding_enabled !== false,
        minimum_bid_amount: p.minimum_bid_amount,
        my_bid_id: myBidMap[p.id]?.id || null,
        my_bid_amount: myBidMap[p.id]?.bid_amount || null,
        my_bid_status: myBidMap[p.id]?.status || null,
        my_bid_created_at: myBidMap[p.id]?.created_at || null,
        _dedupe_signature: [
          String(p.builder?.id || ''),
          String(p.title || '').trim().toLowerCase(),
          String(p.city || '').trim().toLowerCase(),
          String(p.project_type || '').trim().toLowerCase(),
          Number(p.total_amount || 0),
        ].join('|'),
        _created_ts: Number.isFinite(new Date(p.created_at).getTime()) ? new Date(p.created_at).getTime() : 0,
      }
    })

    const dedupeWindowMs = 10 * 60 * 1000
    const seenBySignature = new Map<string, number>()
    const dedupedProjects = transformed
      .filter((project: any) => {
        const signature = String(project._dedupe_signature || '')
        const createdTs = Number(project._created_ts || 0)

        if (!signature) return true

        const seenAt = seenBySignature.get(signature)
        if (seenAt !== undefined && createdTs > 0 && Math.abs(createdTs - seenAt) <= dedupeWindowMs) {
          return false
        }

        seenBySignature.set(signature, createdTs)
        return true
      })
      .map(({ _dedupe_signature, _created_ts, ...project }: any) => project)

    // Get unique cities for filter
    const { data: cityRows } = await supabase
      .from('projects')
      .select('city')
      .eq('status', 'open')
      .eq('bidding_enabled', true)
      .is('bidding_closed_at', null)
      .is('contractor_id', null)
      .or('visibility.eq.public,visibility.is.null')
      .not('requirements->>visibility', 'eq', 'private')
      .not('city', 'is', null)
    const cities = Array.from(new Set((cityRows || []).map((r: any) => r.city).filter(Boolean))).sort()

    const rawTotal = count || 0
    const totalForResponse = rawTotal <= limitNum ? dedupedProjects.length : rawTotal

    return res.json({
      projects: dedupedProjects,
      total: totalForResponse,
      page: pageNum,
      total_pages: Math.max(1, Math.ceil(totalForResponse / limitNum)),
      cities,
    })
  } catch (err: any) {
    console.error('GET /api/projects/public error:', err)
    return res.status(500).json({ error: err.message })
  }
})

// GET /api/projects/public/:id — full project details for application page
router.get('/projects/public/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    const { data: project, error } = await supabase
      .from('projects')
      .select(`
        id, title, description, project_type, city, state, total_amount,
        start_date, end_date, created_at, visibility, requirements, note_to_contractors, special_requirements,
        total_bids, lowest_bid, highest_bid, bid_deadline, bidding_closed_at, bidding_enabled, minimum_bid_amount,
        builder:users!builder_id(
          id, full_name, city, created_at,
          built_projects:projects!builder_id(id)
        ),
        milestones(id, title, amount, deadline, description, sequence_order)
      `)
      .eq('id', id)
      .eq('status', 'open')
      .single()

    if (error || !project) return res.status(404).json({ error: 'Project not found' })

    const rawVisibility = String((project as any).visibility || (project as any).requirements?.visibility || 'public').toLowerCase()
    if (rawVisibility === 'private') {
      const { data: invitation } = await supabase
        .from('contractor_invitations')
        .select('id, status')
        .eq('project_id', id)
        .eq('contractor_id', dbUser.id)
        .in('status', ['pending', 'accepted'])
        .maybeSingle()

      if (!invitation) {
        return res.status(404).json({ error: 'Project not found' })
      }
    }

    const { data: app } = await supabase
      .from('contractor_applications')
      .select('status')
      .eq('project_id', id)
      .eq('contractor_id', dbUser.id)
      .maybeSingle()

    const { count: applicantCount } = await supabase
      .from('contractor_applications')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', id)

    const { data: myBid } = await supabase
      .from('project_bids')
      .select('id, bid_amount, status, score, discount_percentage, proposed_duration_days, proposed_start_date, proposed_end_date, cover_message, approach, proposed_milestones, created_at')
      .eq('project_id', id)
      .eq('contractor_id', dbUser.id)
      .maybeSingle()

    const builder = project.builder as any
    const builtCount = Array.isArray(builder?.built_projects) ? builder.built_projects.length : 0

    const milestones = (project.milestones as any[] || []).sort((a: any, b: any) => a.sequence_order - b.sequence_order)

    return res.json({
      ...project,
      milestones,
      builder_name: builder?.full_name ? String(builder.full_name).split(' ')[0] : 'Builder',
      builder_city: builder?.city,
      builder_projects_posted: builtCount,
      contractor_profile_completion: Number(dbUser.profile_completion || 0),
      has_applied: !!app,
      application_status: app?.status || null,
      applicant_count: applicantCount || 0,
      has_bid: !!myBid,
      my_bid: myBid || null,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// POST /api/projects/:id/apply — contractor applies to a project
router.post('/projects/:id/apply', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params
    const { cover_message, can_meet_deadline = true, accepts_rates = true, proposed_end_date } = req.body

    if (!cover_message || String(cover_message).length < 100) {
      return res.status(400).json({ error: 'Cover message must be at least 100 characters' })
    }

    const { data: project } = await supabase
      .from('projects')
      .select('id, title, status, builder_id')
      .eq('id', id)
      .single()

    if (!project) return res.status(404).json({ error: 'Project not found' })
    if (project.status !== 'open') return res.status(400).json({ error: 'Project is not open for applications' })

    const { data: existing } = await supabase
      .from('contractor_applications')
      .select('id')
      .eq('project_id', id)
      .eq('contractor_id', dbUser.id)
      .maybeSingle()

    if (existing) return res.status(400).json({ error: 'You have already applied to this project' })

    const { data: app, error } = await supabase
      .from('contractor_applications')
      .insert({
        project_id: id,
        contractor_id: dbUser.id,
        cover_message: String(cover_message).trim(),
        can_meet_deadline,
        accepts_rates,
        proposed_end_date: proposed_end_date || null,
        status: 'pending',
      })
      .select('id')
      .single()

    if (error) throw error

    // Notify builder
    await supabase.from('notifications').insert({
      user_id: project.builder_id,
      title: 'New Application Received! ',
      message: `${dbUser.full_name} has applied to your project "${project.title}"`,
      type: 'system',
      action_url: `/builder/projects/${id}`,
      is_read: false,
    })

    return res.json({ success: true, application_id: app.id })
  } catch (err: any) {
    console.error('POST /api/projects/:id/apply error:', err)
    return res.status(500).json({ error: err.message })
  }
})

export default router

