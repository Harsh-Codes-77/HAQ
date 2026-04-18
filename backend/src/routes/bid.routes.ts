import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'
import { logAudit } from '../services/audit.service.js'
import { notifyMatchingContractors } from '../services/bid-notification.service.js'
import { requireAuth } from '../middleware/auth.middleware.js'
import { validateBody } from '../middleware/validate.middleware.js'

const router = Router()

const ACTIVE_BID_STATUSES = ['active', 'accepted']

const submitBidSchema = z.object({
  project_id: z.string().uuid(),
  bid_amount: z.coerce
    .number()
    .min(100000, 'Minimum bid is INR 1,00,000')
    .max(100000000, 'Maximum bid is INR 10,00,00,000'),
  cover_message: z.string().trim().min(100, 'Cover message must be at least 100 characters').max(1000),
  approach: z.string().trim().max(500).optional(),
  proposed_duration_days: z.coerce
    .number()
    .int()
    .min(1, 'Duration must be at least 1 day')
    .max(1825, 'Duration cannot exceed 5 years'),
  proposed_start_date: z.string().optional(),
  proposed_milestones: z
    .array(
      z.object({
        milestone_id: z.string().uuid(),
        proposed_amount: z.coerce.number().min(0),
        note: z.string().max(200).optional(),
      }),
    )
    .optional()
    .default([]),
})

const acceptBidSchema = z.object({
  message_to_contractor: z.string().max(500).optional(),
})

const updateBidSchema = z.object({
  bid_amount: z.coerce.number().min(100000).max(100000000).optional(),
  cover_message: z.string().trim().min(100).max(1000).optional(),
  approach: z.string().trim().max(500).optional(),
  proposed_duration_days: z.coerce.number().int().min(1).max(1825).optional(),
})

const bidMessageSchema = z.object({
  message: z.string().trim().min(1).max(500, 'Message cannot exceed 500 characters'),
})

const notifyContractorsSchema = z.object({
  project_id: z.string().uuid(),
})

const toFiniteNumber = (value: unknown, fallback = 0) => {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

const parsePositiveInt = (raw: unknown, fallback: number, max: number) => {
  const parsed = Number.parseInt(String(raw ?? ''), 10)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.min(parsed, max)
}

const formatINR = (value: number) => value.toLocaleString('en-IN')

const isBidScoringExtractError = (error: unknown) => {
  if (!error || typeof error !== 'object') return false

  const code = String((error as { code?: unknown }).code ?? '')
  const message = String((error as { message?: unknown }).message ?? '')

  return code === '42883' && /pg_catalog\.extract\(unknown,\s*integer\)/i.test(message)
}

const bidScoringConfigErrorResponse = {
  error:
    'Bidding is temporarily unavailable due to a scoring configuration issue. Please ask support/admin to apply the latest bidding SQL hotfix.',
  code: 'BID_SCORING_CONFIG_ERROR',
}

// ============================================================
// ENDPOINT 1: POST /api/bids/submit
// Contractor submits a bid on a project
// ============================================================
router.post('/submit', requireAuth, validateBody(submitBidSchema), async (req: Request, res: Response) => {
  try {
    const clerkUserId = req.clerkUserId!
    const dbUser = await syncAndGetUser(clerkUserId)
    const data = req.validatedBody as z.infer<typeof submitBidSchema>

    if (dbUser.role !== 'contractor') {
      return res.status(403).json({ error: 'Only contractors can submit bids' })
    }

    const profileCompletion = Number(dbUser.profile_completion || 0)
    if (profileCompletion < 50) {
      return res.status(400).json({
        error: 'Your profile must be at least 50% complete to submit bids.',
        profile_completion: profileCompletion,
        redirect_to: '/contractor/profile',
      })
    }

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, status, total_amount, bid_deadline, bidding_enabled, builder_id, bidding_closed_at, minimum_bid_amount')
      .eq('id', data.project_id)
      .single()

    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    if (project.bidding_enabled === false) {
      return res.status(400).json({ error: 'This project does not accept bids' })
    }

    if (project.status !== 'open') {
      return res.status(400).json({ error: 'This project is no longer accepting bids' })
    }

    if (project.bidding_closed_at) {
      return res.status(400).json({ error: 'Bidding has been closed for this project' })
    }

    if (project.bid_deadline && new Date(project.bid_deadline) < new Date()) {
      return res.status(400).json({ error: 'Bid deadline has passed' })
    }

    const minimumBidAmount = Number(project.minimum_bid_amount || 0)
    if (minimumBidAmount > 0 && data.bid_amount < minimumBidAmount) {
      return res.status(400).json({
        error: `Minimum bid amount is ₹${minimumBidAmount.toLocaleString('en-IN')}`,
        minimum_bid_amount: minimumBidAmount,
      })
    }

    if (project.builder_id === dbUser.id) {
      return res.status(400).json({ error: 'You cannot bid on your own project' })
    }

    // Legacy contractor_applications statuses are not used to block bidding.
    // Bids and applications are treated as independent systems.

    const { data: existingBid } = await supabase
      .from('project_bids')
      .select('id, status')
      .eq('project_id', data.project_id)
      .eq('contractor_id', dbUser.id)
      .maybeSingle()

    if (existingBid) {
      if (existingBid.status === 'active') {
        return res.status(400).json({
          error: 'You have already submitted a bid on this project',
          existing_bid_id: existingBid.id,
        })
      }

      if (existingBid.status === 'withdrawn') {
        return res.status(400).json({
          error: 'You withdrew your bid and cannot re-bid on this project.',
        })
      }

      return res.status(400).json({
        error: `You already have a bid on this project with status: ${existingBid.status}`,
        existing_bid_id: existingBid.id,
      })
    }

    if (data.proposed_milestones.length > 0) {
      const proposedTotal = data.proposed_milestones.reduce((sum, milestone) => sum + milestone.proposed_amount, 0)
      if (Math.abs(proposedTotal - data.bid_amount) > 1) {
        return res.status(400).json({
          error: 'Proposed milestone amounts must sum to your bid amount',
          proposed_total: proposedTotal,
          bid_amount: data.bid_amount,
        })
      }
    }

    const startDate = data.proposed_start_date ? new Date(data.proposed_start_date) : new Date()
    if (!Number.isFinite(startDate.getTime())) {
      return res.status(400).json({ error: 'Invalid proposed_start_date' })
    }

    const endDate = new Date(startDate)
    endDate.setDate(endDate.getDate() + data.proposed_duration_days)

    const originalBudget = toFiniteNumber(project.total_amount)

    const { data: bid, error: bidError } = await supabase
      .from('project_bids')
      .insert({
        project_id: data.project_id,
        contractor_id: dbUser.id,
        bid_amount: data.bid_amount,
        original_budget: originalBudget,
        cover_message: data.cover_message,
        approach: data.approach || null,
        proposed_duration_days: data.proposed_duration_days,
        proposed_start_date: startDate.toISOString().slice(0, 10),
        proposed_end_date: endDate.toISOString().slice(0, 10),
        proposed_milestones: data.proposed_milestones,
        expires_at: project.bid_deadline || null,
        status: 'active',
      })
      .select('id, score, discount_percentage')
      .single()

    if (bidError) {
      if (bidError.code === '23505') {
        return res.status(400).json({ error: 'You have already bid on this project' })
      }

      if (isBidScoringExtractError(bidError)) {
        return res.status(500).json(bidScoringConfigErrorResponse)
      }

      throw bidError
    }

    await supabase
      .from('bid_notifications')
      .update({ bid_submitted: true, bid_id: bid.id })
      .eq('project_id', data.project_id)
      .eq('contractor_id', dbUser.id)

    await supabase.from('notifications').insert({
      user_id: project.builder_id,
      title: 'DROITS: New Bid Received',
      message: `${dbUser.full_name} submitted a bid of INR ${formatINR(data.bid_amount)} on "${project.title}".${
        project.bid_deadline
          ? ` Bidding closes on ${new Date(project.bid_deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.`
          : ' Open bidding is enabled for this project.'
      }`,
      type: 'system',
      action_url: `/builder/projects/${data.project_id}?tab=bids`,
    })

    await logAudit({
      actor_id: dbUser.id,
      actor_role: 'contractor',
      action: 'BID_SUBMITTED',
      target_type: 'project',
      target_id: data.project_id,
      details: { bid_amount: data.bid_amount, bid_id: bid.id },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.status(201).json({
      success: true,
      bid_id: bid.id,
      score: bid.score,
      discount_percentage: bid.discount_percentage,
      message: 'Your bid has been submitted. The builder has been notified.',
    })
  } catch (err: any) {
    console.error('POST /api/bids/submit error:', err)
    return res.status(500).json({ error: err.message || 'Failed to submit bid' })
  }
})

// ============================================================
// ENDPOINT 2: GET /api/bids/project/:projectId
// Builder gets all bids for their project
// ============================================================
router.get('/project/:projectId', requireAuth, async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { projectId } = req.params
    const { sort = 'score', status = 'active' } = req.query as Record<string, string>

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, builder_id, total_amount, status, total_bids, lowest_bid, highest_bid')
      .eq('id', projectId)
      .single()

    if (projectError || !project) return res.status(404).json({ error: 'Project not found' })

    if (project.builder_id !== dbUser.id && dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' })
    }

    let orderColumn = 'score'
    let ascending = false

    switch (sort) {
      case 'price_low':
        orderColumn = 'bid_amount'
        ascending = true
        break
      case 'price_high':
        orderColumn = 'bid_amount'
        ascending = false
        break
      case 'rating':
        orderColumn = 'score'
        ascending = false
        break
      case 'fastest':
        orderColumn = 'proposed_duration_days'
        ascending = true
        break
      case 'newest':
        orderColumn = 'created_at'
        ascending = false
        break
      case 'oldest':
        orderColumn = 'created_at'
        ascending = true
        break
      default:
        orderColumn = 'score'
        ascending = false
    }

    let query = supabase
      .from('project_bids')
      .select(`
        id, bid_amount, original_budget, discount_percentage,
        cover_message, approach, proposed_duration_days,
        proposed_start_date, proposed_end_date,
        proposed_milestones, status, score,
        selected_at, rejected_at, rejection_reason,
        expires_at, created_at,
        contractor:users!contractor_id (
          id, full_name, city, state, rating, total_reviews,
          profile_photo_url, specializations, bio,
          aadhaar_verified, gst_number, bocw_verified,
          insurance_verified, profile_completion,
          years_experience, experience_level
        )
      `)
      .eq('project_id', projectId)

    if (status !== 'all') {
      query = query.eq('status', status)
    }

    query = query.order(orderColumn, { ascending })

    const [{ data: bids, error }, { count: notifiedContractorsCount, error: notifiedCountError }] = await Promise.all([
      query,
      supabase
        .from('bid_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('project_id', projectId),
    ])

    if (error) throw error

    if (notifiedCountError) {
      console.warn('GET /api/bids/project/:projectId notified count warning:', notifiedCountError)
    }

    const activeBids = (bids || []).filter((bid: any) => bid.status === 'active')
    const avgBidAmount =
      activeBids.length > 0
        ? activeBids.reduce((sum: number, bid: any) => sum + toFiniteNumber(bid.bid_amount), 0) / activeBids.length
        : 0

    const projectBudget = toFiniteNumber(project.total_amount)

    return res.json({
      bids: (bids || []).map((bid: any) => ({
        ...bid,
        contractor_name: bid.contractor?.full_name,
        contractor_rating: bid.contractor?.rating,
        contractor_city: bid.contractor?.city,
        contractor_photo: bid.contractor?.profile_photo_url,
        contractor_specializations: bid.contractor?.specializations || [],
        contractor_aadhaar_verified: bid.contractor?.aadhaar_verified,
        contractor_gst_verified: Boolean(bid.contractor?.gst_number),
        contractor_reviews: bid.contractor?.total_reviews,
        savings_amount: projectBudget - toFiniteNumber(bid.bid_amount),
      })),
      stats: {
        total_bids: bids?.length || 0,
        active_bids: activeBids.length,
        lowest_bid: project.lowest_bid,
        highest_bid: project.highest_bid,
        avg_bid: Math.round(avgBidAmount),
        project_budget: project.total_amount,
        notified_contractors: notifiedContractorsCount || 0,
        avg_discount:
          projectBudget > 0
            ? ((projectBudget - avgBidAmount) / projectBudget * 100).toFixed(1)
            : '0',
      },
    })
  } catch (err: any) {
    console.error('GET /api/bids/project/:projectId error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch project bids' })
  }
})

// ============================================================
// ENDPOINT 3: GET /api/bids/my
// Contractor sees all their own bids
// ============================================================
router.get('/my', requireAuth, async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    if (dbUser.role !== 'contractor') {
      return res.status(403).json({ error: 'Contractors only' })
    }

    const { status = 'all', page = '1', limit = '10' } = req.query as Record<string, string>
    const pageNum = parsePositiveInt(page, 1, 10000)
    const limitNum = parsePositiveInt(limit, 10, 50)

    let query = supabase
      .from('project_bids')
      .select(
        `
        id, bid_amount, original_budget, discount_percentage,
        proposed_duration_days, status, score,
        selected_at, created_at, expires_at,
        project:projects!project_id (
          id, title, project_type, city, state,
          total_amount, status,
          total_bids, lowest_bid
        )
      `,
        { count: 'exact' },
      )
      .eq('contractor_id', dbUser.id)

    if (status !== 'all') {
      query = query.eq('status', status)
    }

    query = query.order('created_at', { ascending: false }).range((pageNum - 1) * limitNum, pageNum * limitNum - 1)

    const { data: bids, count, error } = await query
    if (error) throw error

    return res.json({
      bids: (bids || []).map((bid: any) => ({
        ...bid,
        project_title: bid.project?.title,
        project_type: bid.project?.project_type,
        project_city: bid.project?.city,
        project_budget: bid.project?.total_amount,
        project_status: bid.project?.status,
        total_competing_bids: bid.project?.total_bids,
        lowest_competing_bid: bid.project?.lowest_bid,
        is_lowest_bid: toFiniteNumber(bid.bid_amount) === toFiniteNumber(bid.project?.lowest_bid, -1),
      })),
      total: count || 0,
      page: pageNum,
      total_pages: Math.ceil((count || 0) / limitNum),
    })
  } catch (err: any) {
    console.error('GET /api/bids/my error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch bids' })
  }
})

// ============================================================
// ENDPOINT 10: GET /api/bids/stats/project/:projectId
// Quick stats for builder sidebar/header
// ============================================================
router.get('/stats/project/:projectId', requireAuth, async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { projectId } = req.params

    const { data: project, error } = await supabase
      .from('projects')
      .select('builder_id, total_bids, lowest_bid, highest_bid, total_amount')
      .eq('id', projectId)
      .single()

    if (error || !project) return res.status(404).json({ error: 'Project not found' })

    if (project.builder_id !== dbUser.id && dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' })
    }

    const budget = toFiniteNumber(project.total_amount)
    const lowestBid = toFiniteNumber(project.lowest_bid, budget)

    return res.json({
      total_bids: project.total_bids || 0,
      lowest_bid: project.lowest_bid,
      highest_bid: project.highest_bid,
      budget: project.total_amount,
      potential_savings: budget - lowestBid,
    })
  } catch (err: any) {
    console.error('GET /api/bids/stats/project/:projectId error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch bid stats' })
  }
})

// ============================================================
// ENDPOINT 9: POST /api/bids/notify-contractors
// Notify matching contractors for a project
// ============================================================
router.post('/notify-contractors', requireAuth, validateBody(notifyContractorsSchema), async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { project_id } = req.validatedBody as z.infer<typeof notifyContractorsSchema>

    if (dbUser.role !== 'builder' && dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Builders or admins only' })
    }

    let projectQuery = supabase.from('projects').select('id, builder_id').eq('id', project_id)
    if (dbUser.role !== 'admin') {
      projectQuery = projectQuery.eq('builder_id', dbUser.id)
    }

    const { data: project, error: projectError } = await projectQuery.single()
    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const notifiedCount = await notifyMatchingContractors(project_id, dbUser)

    await logAudit({
      actor_id: dbUser.id,
      actor_role: dbUser.role,
      action: 'BID_CONTRACTORS_NOTIFIED',
      target_type: 'project',
      target_id: project_id,
      details: { notified_count: notifiedCount },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.json({
      success: true,
      notified_count: notifiedCount,
      message: `${notifiedCount} contractors notified about this project.`,
    })
  } catch (err: any) {
    console.error('POST /api/bids/notify-contractors error:', err)
    return res.status(500).json({ error: err.message || 'Failed to notify contractors' })
  }
})

// ============================================================
// ENDPOINT 4: GET /api/bids/:bidId
// Get single bid detail for builder/contractor/admin
// ============================================================
router.get('/:bidId', requireAuth, async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { bidId } = req.params

    const { data: bid, error: bidError } = await supabase
      .from('project_bids')
      .select(
        `
        *,
        contractor:users!contractor_id (
          id, full_name, city, state, rating, total_reviews,
          profile_photo_url, specializations, bio,
          aadhaar_verified, gst_number, bocw_verified,
          insurance_verified, profile_completion,
          years_experience, experience_level
        ),
        project:projects!project_id (
          id, title, builder_id, total_amount, status,
          start_date, end_date,
          milestones (
            id, title, amount, sequence_order, deadline
          )
        )
      `,
      )
      .eq('id', bidId)
      .single()

    if (bidError || !bid) return res.status(404).json({ error: 'Bid not found' })

    const isContractor = bid.contractor_id === dbUser.id
    const isBuilder = bid.project?.builder_id === dbUser.id
    const isAdmin = dbUser.role === 'admin'

    if (!isContractor && !isBuilder && !isAdmin) {
      return res.status(403).json({ error: 'Not authorized' })
    }

    const { data: messages, error: messageError } = await supabase
      .from('bid_messages')
      .select('id, message, is_read, created_at, sender:users!sender_id(id, full_name, role, profile_photo_url)')
      .eq('bid_id', bidId)
      .order('created_at', { ascending: true })

    if (messageError) throw messageError

    let rankPosition: number | null = null
    let totalRanked = 0

    if (bid.project_id) {
      const { data: rankedBids } = await supabase
        .from('project_bids')
        .select('id')
        .eq('project_id', bid.project_id)
        .in('status', ['active', 'accepted'])
        .order('score', { ascending: false, nullsFirst: false })
        .order('bid_amount', { ascending: true })
        .order('created_at', { ascending: true })

      totalRanked = rankedBids?.length || 0
      const rankIndex = (rankedBids || []).findIndex((rankedBid) => rankedBid.id === bid.id)
      rankPosition = rankIndex >= 0 ? rankIndex + 1 : null
    }

    return res.json({
      ...bid,
      messages: messages || [],
      can_message: isContractor || isBuilder,
      rank_position: rankPosition,
      total_ranked: totalRanked,
    })
  } catch (err: any) {
    console.error('GET /api/bids/:bidId error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch bid details' })
  }
})

// ============================================================
// ENDPOINT 5: PUT /api/bids/:bidId/accept
// Builder accepts a bid and closes bidding for the project
// ============================================================
router.put('/:bidId/accept', requireAuth, validateBody(acceptBidSchema), async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { bidId } = req.params
    const { message_to_contractor } = req.validatedBody as z.infer<typeof acceptBidSchema>

    const { data: bid, error: bidError } = await supabase
      .from('project_bids')
      .select(`
        id, project_id, contractor_id, bid_amount, proposed_milestones,
        proposed_duration_days, proposed_start_date, proposed_end_date,
        project:projects!project_id (
          id, title, builder_id, status, total_amount, bidding_closed_at
        )
      `)
      .eq('id', bidId)
      .eq('status', 'active')
      .single()

    if (bidError || !bid) {
      return res.status(404).json({ error: 'Bid not found or already closed' })
    }

    const project = bid.project as any

    if (project.builder_id !== dbUser.id) {
      return res.status(403).json({ error: 'Only the project builder can accept bids' })
    }

    if (project.status !== 'open') {
      return res.status(400).json({ error: 'Project is not open for bid acceptance' })
    }

    if (project.bidding_closed_at) {
      return res.status(400).json({ error: 'Bidding has already been closed' })
    }

    const { data: latestProject, error: latestProjectError } = await supabase
      .from('projects')
      .select('winning_bid_id, bidding_closed_at')
      .eq('id', project.id)
      .single()

    if (latestProjectError) throw latestProjectError

    if (latestProject?.winning_bid_id) {
      return res.status(409).json({
        error: 'A bid has already been accepted for this project',
        winning_bid_id: latestProject.winning_bid_id,
      })
    }

    if (latestProject?.bidding_closed_at) {
      return res.status(400).json({ error: 'Bidding has already been closed' })
    }

    const nowIso = new Date().toISOString()

    const { data: updatedProject, error: projectUpdateError } = await supabase
      .from('projects')
      .update({
        contractor_id: bid.contractor_id,
        status: 'funded',
        total_amount: bid.bid_amount,
        bidding_closed_at: nowIso,
        winning_bid_id: bidId,
        updated_at: nowIso,
      })
      .eq('id', project.id)
      .eq('status', 'open')
      .is('winning_bid_id', null)
      .is('bidding_closed_at', null)
      .select('id')
      .maybeSingle()

    if (projectUpdateError) throw projectUpdateError
    if (!updatedProject) {
      return res.status(409).json({
        error: 'A bid has already been accepted for this project',
      })
    }

    const { data: acceptedRow, error: acceptError } = await supabase
      .from('project_bids')
      .update({
        status: 'accepted',
        selected_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', bidId)
      .eq('status', 'active')
      .select('id')
      .maybeSingle()

    if (acceptError) throw acceptError
    if (!acceptedRow) {
      await supabase
        .from('projects')
        .update({
          contractor_id: null,
          status: 'open',
          bidding_closed_at: null,
          winning_bid_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', project.id)
        .eq('winning_bid_id', bidId)

      return res.status(409).json({ error: 'This bid is no longer active and cannot be accepted' })
    }

    const { data: rejectedBids, error: rejectError } = await supabase
      .from('project_bids')
      .update({
        status: 'rejected',
        rejected_at: nowIso,
        rejection_reason: 'Another contractor was selected for this project.',
        updated_at: nowIso,
      })
      .eq('project_id', project.id)
      .eq('status', 'active')
      .neq('id', bidId)
      .select('contractor_id')

    if (rejectError) throw rejectError

    const proposedMilestones = Array.isArray(bid.proposed_milestones) ? bid.proposed_milestones : []
    if (proposedMilestones.length > 0) {
      for (const proposal of proposedMilestones as any[]) {
        if (!proposal?.milestone_id) continue
        const milestoneAmount = toFiniteNumber(proposal.proposed_amount)

        const { error: milestoneError } = await supabase
          .from('milestones')
          .update({ amount: milestoneAmount })
          .eq('id', String(proposal.milestone_id))
          .eq('project_id', project.id)

        if (milestoneError) throw milestoneError
      }
    }

    const acceptedAmount = toFiniteNumber(bid.bid_amount)

    await supabase.from('notifications').insert({
      user_id: bid.contractor_id,
      title: 'DROITS: Your bid was accepted',
      message: `Your bid of INR ${formatINR(acceptedAmount)} for "${project.title}" was accepted.${
        message_to_contractor ? ` Message from builder: "${message_to_contractor}".` : ''
      } Bidding is now closed for this project. Please wait for escrow funding before starting work.`,
      type: 'payment',
      action_url: `/contractor/projects`,
    })

    if (rejectedBids && rejectedBids.length > 0) {
      const rejectionNotifications = rejectedBids.map((rejectedBid: any) => ({
        user_id: rejectedBid.contractor_id,
        title: 'DROITS: Project awarded to another contractor',
        message: `Thank you for bidding on "${project.title}". Bidding is now closed and the builder selected another contractor.`,
        type: 'system' as const,
        action_url: `/contractor/browse`,
      }))

      await supabase.from('notifications').insert(rejectionNotifications)
    }

    await supabase.from('notifications').insert({
      user_id: dbUser.id,
      title: 'DROITS: Contractor hired successfully',
      message: `You hired a contractor for "${project.title}" and bidding is now closed. Next step: fund escrow to activate the project.`,
      type: 'system',
      action_url: `/builder/payments#fund`,
    })

    await logAudit({
      actor_id: dbUser.id,
      actor_role: 'builder',
      action: 'BID_ACCEPTED',
      target_type: 'bid',
      target_id: String(bidId),
      details: {
        project_id: project.id,
        contractor_id: bid.contractor_id,
        winning_bid_amount: acceptedAmount,
        total_bids_rejected: rejectedBids?.length || 0,
      },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.json({
      success: true,
      message: 'Bid accepted. Contractor has been notified.',
      contractor_id: bid.contractor_id,
      accepted_amount: bid.bid_amount,
      bids_rejected: rejectedBids?.length || 0,
    })
  } catch (err: any) {
    console.error('PUT /api/bids/:bidId/accept error:', err)
    return res.status(500).json({ error: err.message || 'Failed to accept bid' })
  }
})

// ============================================================
// ENDPOINT 6: PUT /api/bids/:bidId/withdraw
// Contractor withdraws own active bid
// ============================================================
router.put('/:bidId/withdraw', requireAuth, async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { bidId } = req.params

    if (dbUser.role !== 'contractor') {
      return res.status(403).json({ error: 'Contractors only' })
    }

    const { data: bid, error: bidError } = await supabase
      .from('project_bids')
      .select('id, contractor_id, status, project_id')
      .eq('id', bidId)
      .eq('contractor_id', dbUser.id)
      .single()

    if (bidError || !bid) return res.status(404).json({ error: 'Bid not found' })

    if (bid.status !== 'active') {
      return res.status(400).json({ error: `Cannot withdraw a bid with status: ${bid.status}` })
    }

    const { error: updateError } = await supabase
      .from('project_bids')
      .update({ status: 'withdrawn', updated_at: new Date().toISOString() })
      .eq('id', bidId)

    if (updateError) {
      if (isBidScoringExtractError(updateError)) {
        return res.status(500).json(bidScoringConfigErrorResponse)
      }
      throw updateError
    }

    await logAudit({
      actor_id: dbUser.id,
      actor_role: 'contractor',
      action: 'BID_WITHDRAWN',
      target_type: 'bid',
      target_id: String(bidId),
      details: { project_id: bid.project_id },
      ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
    })

    return res.json({ success: true, message: 'Bid withdrawn successfully' })
  } catch (err: any) {
    console.error('PUT /api/bids/:bidId/withdraw error:', err)
    return res.status(500).json({ error: err.message || 'Failed to withdraw bid' })
  }
})

// ============================================================
// ENDPOINT 7: PUT /api/bids/:bidId/update
// Contractor updates own active bid
// ============================================================
router.put('/:bidId/update', requireAuth, validateBody(updateBidSchema), async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { bidId } = req.params
    const payload = req.validatedBody as z.infer<typeof updateBidSchema>

    if (dbUser.role !== 'contractor') {
      return res.status(403).json({ error: 'Contractors only' })
    }

    const { data: bid, error: bidError } = await supabase
      .from('project_bids')
      .select('id, contractor_id, status, project_id, proposed_start_date')
      .eq('id', bidId)
      .eq('contractor_id', dbUser.id)
      .single()

    if (bidError || !bid) return res.status(404).json({ error: 'Bid not found' })

    if (bid.status !== 'active') {
      return res.status(400).json({ error: 'Can only update active bids' })
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }

    if (payload.bid_amount !== undefined) updates.bid_amount = payload.bid_amount
    if (payload.cover_message !== undefined) updates.cover_message = payload.cover_message
    if (payload.approach !== undefined) updates.approach = payload.approach
    if (payload.proposed_duration_days !== undefined) {
      updates.proposed_duration_days = payload.proposed_duration_days

      const startDate = bid.proposed_start_date ? new Date(String(bid.proposed_start_date)) : new Date()
      if (Number.isFinite(startDate.getTime())) {
        const endDate = new Date(startDate)
        endDate.setDate(endDate.getDate() + payload.proposed_duration_days)
        updates.proposed_end_date = endDate.toISOString().slice(0, 10)
      }
    }

    const { error: updateError } = await supabase.from('project_bids').update(updates).eq('id', bidId)
    if (updateError) {
      if (isBidScoringExtractError(updateError)) {
        return res.status(500).json(bidScoringConfigErrorResponse)
      }
      throw updateError
    }

    return res.json({ success: true, message: 'Bid updated successfully' })
  } catch (err: any) {
    console.error('PUT /api/bids/:bidId/update error:', err)
    return res.status(500).json({ error: err.message || 'Failed to update bid' })
  }
})

// ============================================================
// ENDPOINT 8: POST /api/bids/:bidId/message
// Send message in bid thread
// ============================================================
router.post('/:bidId/message', requireAuth, validateBody(bidMessageSchema), async (req: Request, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { bidId } = req.params
    const { message } = req.validatedBody as z.infer<typeof bidMessageSchema>

    const { data: bid, error: bidError } = await supabase
      .from('project_bids')
      .select('id, contractor_id, status, project:projects!project_id(id, builder_id, title)')
      .eq('id', bidId)
      .single()

    if (bidError || !bid) return res.status(404).json({ error: 'Bid not found' })

    const project = bid.project as any
    const isContractor = bid.contractor_id === dbUser.id
    const isBuilder = project?.builder_id === dbUser.id

    if (!isContractor && !isBuilder) {
      return res.status(403).json({ error: 'Not authorized' })
    }

    if (!ACTIVE_BID_STATUSES.includes(String(bid.status || ''))) {
      return res.status(400).json({ error: 'Cannot message on a closed bid' })
    }

    const receiverId = isContractor ? project.builder_id : bid.contractor_id

    const { data: insertedMessage, error: messageError } = await supabase
      .from('bid_messages')
      .insert({
        bid_id: bidId,
        project_id: project.id,
        sender_id: dbUser.id,
        receiver_id: receiverId,
        message,
      })
      .select('id, bid_id, message, sender_id, receiver_id, created_at')
      .single()

    if (messageError || !insertedMessage) throw messageError

    await supabase.from('notifications').insert({
      user_id: receiverId,
      title: 'DROITS: New bid discussion message',
      message: `${dbUser.full_name}: "${message.slice(0, 80)}${message.length > 80 ? '...' : ''}"`,
      type: 'system',
      action_url: isContractor
        ? `/builder/projects/${project.id}?tab=bids&bid=${bidId}`
        : `/contractor/bids/${bidId}`,
    })

    return res.json({ success: true, message: insertedMessage })
  } catch (err: any) {
    console.error('POST /api/bids/:bidId/message error:', err)
    return res.status(500).json({ error: err.message || 'Failed to send bid message' })
  }
})

export default router
