import { Router, type NextFunction, type Request, type Response } from 'express'
import { z } from 'zod'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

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
      query = query.eq('status', status)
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
    requirements,
    milestones,
  } = parsed.data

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
        requirements,
        visibility: requirements.visibility,
        note_to_contractors: requirements.note_to_contractors || null,
        builder_id: dbUser.id,
        status: 'open',
        escrow_amount: 0,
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
      message: `Your project "${title}" is now live and accepting contractor applications.`,
      type: 'system',
      action_url: `/builder/projects/${project.id}`,
    })

    return res.status(201).json({ project_id: project.id, status: 'open', title: project.title })
  } catch (err: any) {
    console.error('POST /api/projects error:', err)
    return res.status(500).json({ error: err.message || 'Failed to create project. Please try again.' })
  }
})

router.get('/projects/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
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

export default router
