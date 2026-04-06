import { Router, type NextFunction, type Request, type Response } from 'express'
import { z } from 'zod'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'
import { logAudit } from '../services/audit.service.js'

const router = Router()

type AuthedRequest = Request & { clerkUserId?: string }

type DisputeStatus =
  | 'open'
  | 'under_review'
  | 'resolved_builder'
  | 'resolved_contractor'
  | 'escalated'
  | 'withdrawn'

const LISTABLE_STATUSES: DisputeStatus[] = [
  'open',
  'under_review',
  'resolved_builder',
  'resolved_contractor',
  'escalated',
  'withdrawn',
]
const LIST_FILTER_STATUSES = ['all', 'resolved', ...LISTABLE_STATUSES] as const

const OPEN_LIKE_STATUSES: DisputeStatus[] = ['open', 'under_review', 'escalated']

const createDisputeSchema = z.object({
  project_id: z.string().uuid(),
  milestone_id: z.string().uuid(),
  description: z.string().trim().min(50).max(1000),
  evidence_urls: z.array(z.string().url()).max(5).optional().default([]),
})

const respondSchema = z.object({
  message: z.string().trim().min(20).max(1000),
  evidence_urls: z.array(z.string().url()).max(5).optional().default([]),
})

const getAuth = (req: Request) => ({ userId: req.headers.authorization?.split(' ')[1] || null })

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
}

const parsePositiveInt = (raw: string | undefined, fallback: number, max = 100) => {
  const value = Number.parseInt(raw || '', 10)
  if (!Number.isFinite(value) || value < 1) return fallback
  return Math.min(value, max)
}

const statusUrgencyWeight: Record<DisputeStatus, number> = {
  open: 0,
  under_review: 1,
  escalated: 2,
  resolved_builder: 3,
  resolved_contractor: 3,
  withdrawn: 4,
}

const toShortId = (id: string) => id.slice(0, 8).toUpperCase()

router.get('/my/counts', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects, error: projectsError } = await supabase
      .from('projects')
      .select('id')
      .or(`builder_id.eq.${dbUser.id},contractor_id.eq.${dbUser.id}`)

    if (projectsError) throw projectsError

    const projectIds = (projects || []).map((p: any) => String(p.id))

    if (projectIds.length === 0) {
      return res.json({ open: 0, under_review: 0, resolved: 0, total: 0 })
    }

    const { data: disputes, error: disputesError } = await supabase
      .from('disputes')
      .select('status')
      .in('project_id', projectIds)

    if (disputesError) throw disputesError

    const list = (disputes || []) as Array<{ status: DisputeStatus }>
    const openCount = list.filter((d) => d.status === 'open').length
    const underReviewCount = list.filter((d) => d.status === 'under_review').length
    const resolvedCount = list.filter((d) => ['resolved_builder', 'resolved_contractor'].includes(d.status)).length

    return res.json({
      open: openCount,
      under_review: underReviewCount,
      resolved: resolvedCount,
      total: list.length,
    })
  } catch (err: any) {
    console.error('GET /api/disputes/my/counts error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch dispute counts' })
  }
})

router.get('/my', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const status = String(req.query.status || 'all').toLowerCase()
    const projectId = String(req.query.project_id || 'all')
    const sort = String(req.query.sort || 'newest').toLowerCase()
    const page = parsePositiveInt(String(req.query.page || '1'), 1)
    const limit = parsePositiveInt(String(req.query.limit || '10'), 10, 50)

    if (!LIST_FILTER_STATUSES.includes(status as (typeof LIST_FILTER_STATUSES)[number])) {
      return res.status(400).json({ error: 'Invalid status filter' })
    }

    const { data: projects, error: projectsError } = await supabase
      .from('projects')
      .select('id, title, status, contractor_id, builder_id')
      .or(`builder_id.eq.${dbUser.id},contractor_id.eq.${dbUser.id}`)
      .order('created_at', { ascending: false })

    if (projectsError) throw projectsError

    const projectRows = (projects || []) as Array<{ id: string; title: string; status: string; contractor_id: string | null; builder_id: string | null }>
    const projectIds = projectRows.map((p) => p.id)
    const projectTitleMap = new Map(projectRows.map((p) => [p.id, p.title]))

    if (projectIds.length === 0) {
      return res.json({
        disputes: [],
        total: 0,
        page: 1,
        total_pages: 0,
        projects: [],
      })
    }

    let query = supabase
      .from('disputes')
      .select(
        `
          id,
          status,
          description,
          evidence_urls,
          created_at,
          resolved_at,
          resolution_notes,
          project_id,
          milestone_id,
          raised_by,
          milestone:milestones!milestone_id(title, amount, status)
        `,
        { count: 'exact' },
      )
      .in('project_id', projectIds)

    if (status === 'resolved') {
      query = query.in('status', ['resolved_builder', 'resolved_contractor'])
    } else if (status !== 'all') {
      query = query.eq('status', status)
    }
    if (projectId !== 'all') query = query.eq('project_id', projectId)

    if (sort === 'oldest') {
      query = query.order('created_at', { ascending: true })
      const from = (page - 1) * limit
      const to = from + limit - 1
      query = query.range(from, to)
      const { data, error, count } = await query
      if (error) throw error

      const disputes = (data || []).map((item: any) => ({
        ...item,
        short_id: toShortId(String(item.id)),
        project_title: projectTitleMap.get(String(item.project_id)) || 'Unknown Project',
        milestone_title: item.milestone?.title || null,
        milestone_amount: item.milestone?.amount || null,
        milestone_status: item.milestone?.status || null,
      }))

      return res.json({
        disputes,
        total: count || 0,
        page,
        total_pages: Math.ceil((count || 0) / limit),
        projects: projectRows.map((p) => ({ id: p.id, title: p.title })),
      })
    }

    if (sort === 'urgent') {
      query = query.order('created_at', { ascending: true })
      const { data, error, count } = await query
      if (error) throw error

      const allRows = (data || []) as Array<any>
      const sorted = allRows.sort((a, b) => {
        const left = statusUrgencyWeight[String(a.status) as DisputeStatus] ?? 99
        const right = statusUrgencyWeight[String(b.status) as DisputeStatus] ?? 99
        if (left !== right) return left - right
        return new Date(String(a.created_at)).getTime() - new Date(String(b.created_at)).getTime()
      })

      const from = (page - 1) * limit
      const paginated = sorted.slice(from, from + limit)

      const disputes = paginated.map((item: any) => ({
        ...item,
        short_id: toShortId(String(item.id)),
        project_title: projectTitleMap.get(String(item.project_id)) || 'Unknown Project',
        milestone_title: item.milestone?.title || null,
        milestone_amount: item.milestone?.amount || null,
        milestone_status: item.milestone?.status || null,
      }))

      return res.json({
        disputes,
        total: count || sorted.length,
        page,
        total_pages: Math.ceil(((count || sorted.length) as number) / limit),
        projects: projectRows.map((p) => ({ id: p.id, title: p.title })),
      })
    }

    query = query.order('created_at', { ascending: false })
    const from = (page - 1) * limit
    const to = from + limit - 1
    query = query.range(from, to)

    const { data, error, count } = await query
    if (error) throw error

    const disputes = (data || []).map((item: any) => ({
      ...item,
      short_id: toShortId(String(item.id)),
      project_title: projectTitleMap.get(String(item.project_id)) || 'Unknown Project',
      milestone_title: item.milestone?.title || null,
      milestone_amount: item.milestone?.amount || null,
      milestone_status: item.milestone?.status || null,
    }))

    return res.json({
      disputes,
      total: count || 0,
      page,
      total_pages: Math.ceil((count || 0) / limit),
      projects: projectRows.map((p) => ({ id: p.id, title: p.title })),
    })
  } catch (err: any) {
    console.error('GET /api/disputes/my error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch disputes' })
  }
})

router.post('/', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = createDisputeSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors })
    }

    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { project_id, milestone_id, description, evidence_urls } = parsed.data

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, status, builder_id, contractor_id')
      .eq('id', project_id)
      .eq('builder_id', dbUser.id)
      .single()

    if (projectError) throw projectError
    if (!project) return res.status(404).json({ error: 'Project not found' })

    if (String(project.status) !== 'in_progress') {
      return res.status(400).json({ error: 'Disputes can only be raised for in-progress projects' })
    }

    const { data: milestone, error: milestoneError } = await supabase
      .from('milestones')
      .select('id, title, status, amount')
      .eq('id', milestone_id)
      .eq('project_id', project_id)
      .single()

    if (milestoneError) throw milestoneError
    if (!milestone) return res.status(404).json({ error: 'Milestone not found for this project' })

    if (String(milestone.status) === 'paid') {
      return res.status(400).json({ error: 'Cannot raise dispute for a paid milestone' })
    }

    const { data: existing, error: existingError } = await supabase
      .from('disputes')
      .select('id')
      .eq('milestone_id', milestone_id)
      .in('status', OPEN_LIKE_STATUSES)
      .maybeSingle()

    if (existingError) throw existingError
    if (existing) {
      return res.status(400).json({ error: 'An open dispute already exists for this milestone' })
    }

    const { data: dispute, error: insertError } = await supabase
      .from('disputes')
      .insert({
        project_id,
        milestone_id,
        raised_by: dbUser.id,
        description,
        evidence_urls,
        status: 'open',
      })
      .select('*')
      .single()

    if (insertError) throw insertError

    if (String(milestone.status) === 'pending') {
      await supabase
        .from('milestones')
        .update({ status: 'submitted', submitted_at: new Date().toISOString() })
        .eq('id', milestone_id)
    }

    if (project.contractor_id) {
      await supabase.from('notifications').insert({
        user_id: project.contractor_id,
        title: 'Dispute Raised on Your Milestone',
        message: `A dispute has been raised for project "${project.title}". Please respond within 48 hours.`,
        type: 'dispute',
        action_url: `/contractor/disputes/${dispute.id}`,
      })
    }

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: 'builder',
        action: 'DISPUTE_RAISED',
        target_type: 'dispute',
        target_id: dispute.id,
        details: { project_id, milestone_id },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
    }

    console.log(`[DISPUTE][ADMIN] New dispute raised for project ${project.id}, milestone ${milestone_id}, dispute ${dispute.id}`)

    return res.json({
      success: true,
      dispute: {
        ...dispute,
        short_id: toShortId(String(dispute.id)),
      },
    })
  } catch (err: any) {
    console.error('POST /api/disputes error:', err)
    return res.status(500).json({ error: err.message || 'Failed to create dispute' })
  }
})

router.get('/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const id = String(req.params.id)

    const { data: dispute, error: disputeError } = await supabase
      .from('disputes')
      .select('*')
      .eq('id', id)
      .single()

    if (disputeError) throw disputeError
    if (!dispute) return res.status(404).json({ error: 'Dispute not found' })

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, builder_id, contractor_id, contractor:users!projects_contractor_id_fkey(full_name)')
      .eq('id', dispute.project_id)
      .single()

    if (projectError) throw projectError
    if (!project) return res.status(404).json({ error: 'Project not found' })

    const isBuilder = String(project.builder_id) === dbUser.id
    const isContractor = String(project.contractor_id || '') === dbUser.id

    if (!isBuilder && !isContractor) {
      return res.status(403).json({ error: 'Not authorized' })
    }

    const milestonePromise = dispute.milestone_id
      ? supabase
          .from('milestones')
          .select('id, title, amount, status')
          .eq('id', dispute.milestone_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null } as any)

    const raisedByPromise = supabase
      .from('users')
      .select('id, full_name, role')
      .eq('id', dispute.raised_by)
      .maybeSingle()

    const responsesPromise = supabase
      .from('dispute_responses')
      .select(
        `
          id,
          dispute_id,
          author_id,
          author_role,
          message,
          evidence_urls,
          created_at,
          author:users!author_id(id, full_name, role, profile_photo_url)
        `,
      )
      .eq('dispute_id', id)
      .order('created_at', { ascending: true })

    const [milestoneResult, raisedByResult, responsesResult] = await Promise.all([
      milestonePromise,
      raisedByPromise,
      responsesPromise,
    ])

    if (milestoneResult.error) throw milestoneResult.error
    if (raisedByResult.error) throw raisedByResult.error
    if (responsesResult.error) throw responsesResult.error

    return res.json({
      ...dispute,
      short_id: toShortId(String(dispute.id)),
      project,
      project_title: project.title,
      milestone: milestoneResult.data || null,
      milestone_title: milestoneResult.data?.title || null,
      milestone_amount: milestoneResult.data?.amount || null,
      contractor_name: (project.contractor as any)?.full_name || null,
      raised_by_user: raisedByResult.data || null,
      responses: responsesResult.data || [],
    })
  } catch (err: any) {
    console.error('GET /api/disputes/:id error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch dispute' })
  }
})

router.post('/:id/respond', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = respondSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors })
    }

    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const id = String(req.params.id)

    const { data: dispute, error: disputeError } = await supabase
      .from('disputes')
      .select('id, status, project_id, raised_by')
      .eq('id', id)
      .single()

    if (disputeError) throw disputeError
    if (!dispute) return res.status(404).json({ error: 'Dispute not found' })

    if (!OPEN_LIKE_STATUSES.includes(String(dispute.status) as DisputeStatus)) {
      return res.status(400).json({ error: 'Dispute is no longer active' })
    }

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, builder_id, contractor_id')
      .eq('id', dispute.project_id)
      .single()

    if (projectError) throw projectError
    if (!project) return res.status(404).json({ error: 'Project not found' })

    const isBuilder = String(project.builder_id) === dbUser.id
    const isContractor = String(project.contractor_id || '') === dbUser.id

    if (!isBuilder && !isContractor) {
      return res.status(403).json({ error: 'Not authorized to respond to this dispute' })
    }

    const authorRole = (isBuilder ? 'builder' : 'contractor') as 'builder' | 'contractor'

    const { data: responseRow, error: responseError } = await supabase
      .from('dispute_responses')
      .insert({
        dispute_id: id,
        author_id: dbUser.id,
        author_role: authorRole,
        message: parsed.data.message,
        evidence_urls: parsed.data.evidence_urls,
      })
      .select('*')
      .single()

    if (responseError) throw responseError

    if (authorRole === 'contractor' && String(dispute.status) === 'open') {
      await supabase.from('disputes').update({ status: 'under_review' }).eq('id', id)
    }

    const recipientUserId = authorRole === 'builder' ? project.contractor_id : project.builder_id
    if (recipientUserId) {
      await supabase.from('notifications').insert({
        user_id: recipientUserId,
        title: 'New Dispute Response',
        message: `${dbUser.full_name} posted a response in dispute #${toShortId(id)} for project "${project.title}".`,
        type: 'dispute',
        action_url: authorRole === 'builder' ? `/contractor/disputes/${id}` : `/builder/disputes/${id}`,
      })
    }

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: authorRole,
        action: 'DISPUTE_RESPONDED',
        target_type: 'dispute',
        target_id: id,
        details: { project_id: project.id, response_id: responseRow.id },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
    }

    return res.json({ success: true, response: responseRow })
  } catch (err: any) {
    console.error('POST /api/disputes/:id/respond error:', err)
    return res.status(500).json({ error: err.message || 'Failed to submit response' })
  }
})

router.put('/:id/withdraw', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const id = String(req.params.id)

    const { data: dispute, error: disputeError } = await supabase
      .from('disputes')
      .select('id, status, raised_by, milestone_id, project_id')
      .eq('id', id)
      .single()

    if (disputeError) throw disputeError
    if (!dispute) return res.status(404).json({ error: 'Dispute not found' })

    if (String(dispute.raised_by) !== dbUser.id) {
      return res.status(403).json({ error: 'Only the dispute raiser can withdraw this dispute' })
    }

    if (String(dispute.status) !== 'open') {
      return res.status(400).json({ error: 'Only open disputes can be withdrawn' })
    }

    const { error: updateError } = await supabase
      .from('disputes')
      .update({
        status: 'withdrawn',
        resolution_notes: 'Withdrawn by the builder',
        resolved_at: new Date().toISOString(),
      })
      .eq('id', id)

    if (updateError) throw updateError

    if (dispute.milestone_id) {
      const { data: milestone, error: milestoneError } = await supabase
        .from('milestones')
        .select('id, status')
        .eq('id', dispute.milestone_id)
        .maybeSingle()

      if (milestoneError) throw milestoneError

      if (milestone && String(milestone.status) === 'submitted') {
        await supabase
          .from('milestones')
          .update({ status: 'pending', submitted_at: null })
          .eq('id', dispute.milestone_id)
      }
    }

    const { data: project } = await supabase
      .from('projects')
      .select('title, contractor_id')
      .eq('id', dispute.project_id)
      .single()

    if (project?.contractor_id) {
      await supabase.from('notifications').insert({
        user_id: project.contractor_id,
        title: 'Dispute Withdrawn',
        message: `Dispute #${toShortId(id)} for project "${project.title}" was withdrawn by the builder.`,
        type: 'dispute',
        action_url: `/contractor/projects/${dispute.project_id}`,
      })
    }

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: 'builder',
        action: 'DISPUTE_WITHDRAWN',
        target_type: 'dispute',
        target_id: id,
        details: { project_id: dispute.project_id },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
    }

    return res.json({ success: true })
  } catch (err: any) {
    console.error('PUT /api/disputes/:id/withdraw error:', err)
    return res.status(500).json({ error: err.message || 'Failed to withdraw dispute' })
  }
})

export default router
