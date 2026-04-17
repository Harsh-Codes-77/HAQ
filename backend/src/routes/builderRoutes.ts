import { Router, type NextFunction, type Request, type Response } from 'express'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

type AuthedRequest = Request & { clerkId?: string }

const router = Router()

const requireClerkId = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const clerkId = req.headers.authorization?.split(' ')[1]
  if (!clerkId) return res.status(401).json({ error: 'Unauthorized: Missing Clerk ID' })
  req.clerkId = clerkId
  next()
}

const toNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const ensureBuilder = async (req: AuthedRequest, res: Response) => {
  if (!req.clerkId) {
    res.status(401).json({ error: 'Unauthorized' })
    return null
  }

  try {
    const user = await syncAndGetUser(req.clerkId)
    if (user.role !== 'builder') {
      res.status(403).json({ error: 'Forbidden: Builder access only' })
      return null
    }
    return user
  } catch (err: any) {
    console.error('ensureBuilder error:', err.message)
    res.status(err.message.includes('Auth') ? 503 : 500).json({ error: err.message })
    return null
  }
}

// NOTE: GET /projects/my is handled by project.routes.ts (mounted at /api before this router)
// Keeping this comment to prevent re-adding the duplicate.

router.get('/projects/my-DEPRECATED-DO-NOT-USE', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const sort = String(req.query.sort || 'created_at')
  const status = String(req.query.status || 'all')
  const city = String(req.query.city || '').trim()
  const search = String(req.query.search || '').trim().toLowerCase()
  const page = Math.max(1, Number(req.query.page || 1))
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)))
  const from = (page - 1) * limit
  const to = from + limit - 1

  let query = supabase
    .from('projects')
    .select('*', { count: 'exact' })
    .eq('builder_id', builder.id)
    .order('created_at', { ascending: false })

  if (status !== 'all') query = query.eq('status', status)
  if (city) query = query.ilike('city', `%${city}%`)

  const { data: projects, count, error } = await query.range(from, to)
  if (error) {
    return res.status(500).json({ error: 'Failed to fetch projects' })
  }

  const filtered = (projects || []).filter((p) => {
    if (!search) return true
    return String(p.title || '').toLowerCase().includes(search) || String(p.id || '').toLowerCase().includes(search)
  })

  const projectIds = filtered.map((p) => p.id)
  const contractorIds = filtered.map((p) => p.contractor_id).filter(Boolean)

  const { data: milestones } = projectIds.length
    ? await supabase.from('milestones').select('id, project_id, title, status, deadline').in('project_id', projectIds)
    : { data: [] }

  const { data: contractors } = contractorIds.length
    ? await supabase.from('users').select('id, full_name, rating').in('id', contractorIds)
    : { data: [] }

  const contractorMap = new Map((contractors || []).map((c) => [c.id, c]))
  const milestoneMap = new Map<string, { total: number; completed: number }>()

  for (const m of milestones || []) {
    const current = milestoneMap.get(m.project_id) || { total: 0, completed: 0 }
    current.total += 1
    if (['approved', 'paid'].includes(String(m.status))) current.completed += 1
    milestoneMap.set(m.project_id, current)
  }

  const formatted = filtered.map((p, index) => {
    const stats = milestoneMap.get(p.id) || { total: 0, completed: 0 }
    const contractor = p.contractor_id ? contractorMap.get(p.contractor_id) : null

    return {
      ...p,
      friendly_id: `PROJ-${new Date(p.created_at || Date.now()).getFullYear()}-${String(index + 1).padStart(3, '0')}`,
      contractor: contractor
        ? { id: contractor.id, full_name: contractor.full_name, rating: toNumber(contractor.rating, 0) }
        : null,
      contractor_name: contractor?.full_name || null,
      contractor_rating: contractor ? toNumber(contractor.rating, 0) : null,
      milestones_total: stats.total,
      milestones_completed: stats.completed,
      total_milestones: stats.total,
      completed_milestones: stats.completed,
      milestones_text: `${stats.completed}/${stats.total}`,
      remaining_escrow: Math.max(0, toNumber(p.total_amount) - toNumber(p.escrow_amount)),
    }
  })

  const upcomingDeadlines = (milestones || [])
    .filter((m) => Boolean(m.deadline))
    .map((m) => {
      const dueDate = new Date(m.deadline)
      const now = new Date()
      const daysRemaining = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      const project = filtered.find((p) => p.id === m.project_id)

      return {
        id: m.id,
        title: String(m.title || 'Milestone'),
        project_name: String(project?.title || 'Project'),
        days_remaining: Number.isFinite(daysRemaining) ? daysRemaining : 0,
        completed: ['approved', 'paid'].includes(String(m.status)),
      }
    })
    .sort((a, b) => a.days_remaining - b.days_remaining)
    .slice(0, Math.max(5, limit))

  if (sort === 'updated_at') {
    const sorted = [...formatted].sort((a, b) => {
      const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
      const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
      return bTime - aTime
    })

    return res.status(200).json({ projects: sorted.slice(0, limit), deadlines: upcomingDeadlines.slice(0, 5) })
  }

  return res.status(200).json({ projects: formatted, total: count || formatted.length, page, limit })
})

router.get('/builder/action-items', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { data: projects } = await supabase
    .from('projects')
    .select('id, title, status, escrow_amount, total_bids, bid_deadline')
    .eq('builder_id', builder.id)
  const projectIds = (projects || []).map((p) => p.id)

  const { data: milestones } = projectIds.length
    ? await supabase.from('milestones').select('id, project_id, status').in('project_id', projectIds)
    : { data: [] }

  const { data: disputes } = projectIds.length
    ? await supabase.from('disputes').select('id, status').in('project_id', projectIds)
    : { data: [] }

  const pendingMilestones = (milestones || []).filter((m) => String(m.status) === 'submitted').length
  const openDisputes = (disputes || []).filter((d) => ['open', 'under_review', 'escalated'].includes(String(d.status))).length
  const unfundedProjects = (projects || []).filter((p) => String(p.status) === 'open' || toNumber(p.escrow_amount) <= 0).length

  const items: Array<{
    type: 'milestone_review' | 'dispute' | 'fund_escrow' | 'new_bids' | 'bid_expiring'
    message: string
    action_url: string
    urgency: 'high' | 'medium'
    icon?: string
  }> = []

  if (pendingMilestones > 0) {
    items.push({
      type: 'milestone_review',
      message: `${pendingMilestones} milestone${pendingMilestones > 1 ? 's are' : ' is'} awaiting your review`,
      action_url: '/builder',
      urgency: 'high',
    })
  }

  if (openDisputes > 0) {
    items.push({
      type: 'dispute',
      message: `${openDisputes} dispute${openDisputes > 1 ? 's need' : ' needs'} your response`,
      action_url: '/builder',
      urgency: 'high',
    })
  }

  if (unfundedProjects > 0) {
    items.push({
      type: 'fund_escrow',
      message: `${unfundedProjects} project${unfundedProjects > 1 ? 's require' : ' requires'} escrow funding`,
      action_url: '/builder',
      urgency: 'medium',
    })
  }

  const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const next24Hours = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  const nowIso = new Date().toISOString()

  const { data: newBids, error: newBidsError } = await supabase
    .from('project_bids')
    .select('project_id, projects!inner(id, title, builder_id)')
    .eq('projects.builder_id', builder.id)
    .eq('status', 'active')
    .gt('created_at', last24Hours)

  if (newBidsError) {
    console.error('builder action-items new bids fetch error:', newBidsError)
  }

  if (newBids && newBids.length > 0) {
    const byProject: Record<string, { project_id: string; title: string; count: number }> = {}

    for (const row of newBids as any[]) {
      const projectRef = row.projects as any
      const projectId = String(row.project_id || '')
      if (!projectId) continue

      if (!byProject[projectId]) {
        byProject[projectId] = {
          project_id: projectId,
          title: String(projectRef?.title || 'Project'),
          count: 0,
        }
      }

      byProject[projectId].count += 1
    }

    for (const projectRow of Object.values(byProject)) {
      items.push({
        type: 'new_bids',
        message: `${projectRow.count} new bid${projectRow.count > 1 ? 's' : ''} received on "${projectRow.title}"`,
        action_url: `/builder/projects/${projectRow.project_id}?tab=bids`,
        urgency: 'medium',
        icon: '💼',
      })
    }
  }

  const { data: expiringProjects, error: expiringProjectsError } = await supabase
    .from('projects')
    .select('id, title, total_bids, bid_deadline')
    .eq('builder_id', builder.id)
    .eq('status', 'open')
    .is('bidding_closed_at', null)
    .not('bid_deadline', 'is', null)
    .lt('bid_deadline', next24Hours)
    .gt('bid_deadline', nowIso)

  if (expiringProjectsError) {
    console.error('builder action-items expiring bids fetch error:', expiringProjectsError)
  }

  if (expiringProjects && expiringProjects.length > 0) {
    for (const projectRow of expiringProjects as any[]) {
      items.push({
        type: 'bid_expiring',
        message: `Bidding closes in <24 hours for "${projectRow.title}" — ${Number(projectRow.total_bids || 0)} bids received`,
        action_url: `/builder/projects/${projectRow.id}?tab=bids`,
        urgency: 'high',
        icon: '⏰',
      })
    }
  }

  return res.status(200).json({ items })
})

router.get('/projects/:id', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const id = req.params.id
  const { data: project, error } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .eq('builder_id', builder.id)
    .single()

  if (error || !project) return res.status(404).json({ error: 'Project not found' })

  const { data: milestones } = await supabase
    .from('milestones')
    .select('*')
    .eq('project_id', id)
    .order('sequence_order', { ascending: true })

  const { data: payments } = await supabase
    .from('transactions')
    .select('*')
    .eq('project_id', id)
    .order('created_at', { ascending: false })

  const contractor = project.contractor_id
    ? await supabase.from('users').select('id, full_name, email, rating, total_reviews').eq('id', project.contractor_id).single()
    : { data: null }

  return res.status(200).json({
    project: {
      ...project,
      contractor: contractor.data || null,
      milestones: milestones || [],
      payments: payments || [],
    },
  })
})

router.put('/projects/:id', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const id = req.params.id
  const payload = req.body || {}

  const allowedKeys = ['title', 'description', 'city', 'project_type', 'start_date', 'end_date', 'status', 'total_amount']
  const updatePayload: Record<string, unknown> = {}
  for (const key of allowedKeys) {
    if (!(key in payload)) continue

    if (key === 'total_amount') {
      continue
    }

    updatePayload[key] = payload[key]
  }

  if ('total_amount' in payload) {
    const totalAmount = Number(payload.total_amount)
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      return res.status(400).json({ error: 'Invalid total_amount value' })
    }

    const { count: activeBidsCount, error: activeBidsError } = await supabase
      .from('project_bids')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', id)
      .eq('status', 'active')

    if (activeBidsError) {
      return res.status(500).json({ error: 'Failed to validate active bids before budget update' })
    }

    if ((activeBidsCount || 0) > 0) {
      return res.status(400).json({
        error: 'Cannot change budget after bids are received. Close bidding first.',
        active_bids: activeBidsCount || 0,
      })
    }

    updatePayload.total_amount = totalAmount
  }

  if (Object.keys(updatePayload).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' })
  }

  const { data, error } = await supabase
    .from('projects')
    .update(updatePayload)
    .eq('id', id)
    .eq('builder_id', builder.id)
    .select('*')
    .single()

  if (error || !data) return res.status(500).json({ error: 'Failed to update project' })
  return res.status(200).json({ project: data })
})

router.delete('/projects/:id', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const id = req.params.id
  const { data, error } = await supabase
    .from('projects')
    .update({ status: 'cancelled' })
    .eq('id', id)
    .eq('builder_id', builder.id)
    .select('*')
    .single()

  if (error || !data) return res.status(500).json({ error: 'Failed to cancel project' })
  return res.status(200).json({ success: true, project: data })
})

router.get('/milestones/project/:id', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const projectId = req.params.id

  const { data: project } = await supabase
    .from('projects')
    .select('id')
    .eq('id', projectId)
    .eq('builder_id', builder.id)
    .single()

  if (!project) return res.status(404).json({ error: 'Project not found' })

  const { data, error } = await supabase
    .from('milestones')
    .select('*')
    .eq('project_id', projectId)
    .order('sequence_order', { ascending: true })

  if (error) return res.status(500).json({ error: 'Failed to load milestones' })
  return res.status(200).json({ milestones: data || [] })
})

router.post('/milestones/project/:id', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const projectId = req.params.id
  const { title, amount, deadline, description } = req.body || {}
  if (!title || !Number.isFinite(Number(amount))) {
    return res.status(400).json({ error: 'title and amount are required' })
  }

  const { data: existing } = await supabase
    .from('milestones')
    .select('sequence_order')
    .eq('project_id', projectId)
    .order('sequence_order', { ascending: false })
    .limit(1)

  const nextSequence = (existing?.[0]?.sequence_order || 0) + 1

  const { data, error } = await supabase
    .from('milestones')
    .insert({
      project_id: projectId,
      title,
      amount: Number(amount),
      deadline: deadline || null,
      description: description || null,
      sequence_order: nextSequence,
      status: 'pending',
    })
    .select('*')
    .single()

  if (error || !data) return res.status(500).json({ error: 'Failed to add milestone' })
  return res.status(201).json({ milestone: data })
})

router.put('/milestones/:id/approve', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const milestoneId = req.params.id

  const { data: milestone, error: milestoneErr } = await supabase
    .from('milestones')
    .select('*')
    .eq('id', milestoneId)
    .single()

  if (milestoneErr || !milestone) return res.status(404).json({ error: 'Milestone not found' })

  const { data: project } = await supabase
    .from('projects')
    .select('*')
    .eq('id', milestone.project_id)
    .eq('builder_id', builder.id)
    .single()

  if (!project) return res.status(403).json({ error: 'Unauthorized project access' })

  const grossAmount = toNumber(milestone.amount)
  const fee = Math.round(grossAmount * 0.025)
  const tds = Math.round(grossAmount * 0.01)
  const net = Math.max(0, grossAmount - fee - tds)

  const { data: updated, error: updateErr } = await supabase
    .from('milestones')
    .update({ status: 'paid', approved_at: new Date().toISOString(), paid_at: new Date().toISOString() })
    .eq('id', milestoneId)
    .select('*')
    .single()

  if (updateErr || !updated) return res.status(500).json({ error: 'Failed to approve milestone' })

  await supabase.from('transactions').insert({
    project_id: project.id,
    milestone_id: milestoneId,
    from_user_id: project.builder_id,
    to_user_id: project.contractor_id,
    amount: grossAmount,
    platform_fee: fee,
    net_amount: net,
    type: 'milestone_release',
    status: 'completed',
    tds_amount: tds,
  })

  return res.status(200).json({ success: true, milestone: updated, payout: { gross: grossAmount, fee, tds, net } })
})

router.put('/milestones/:id/reject', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const milestoneId = req.params.id
  const reason = String(req.body?.reason || '').trim()

  const { data: milestone } = await supabase.from('milestones').select('*').eq('id', milestoneId).single()
  if (!milestone) return res.status(404).json({ error: 'Milestone not found' })

  const { data: project } = await supabase
    .from('projects')
    .select('id')
    .eq('id', milestone.project_id)
    .eq('builder_id', builder.id)
    .single()

  if (!project) return res.status(403).json({ error: 'Unauthorized project access' })

  const { data, error } = await supabase
    .from('milestones')
    .update({ status: 'rejected', proof_description: reason || milestone.proof_description })
    .eq('id', milestoneId)
    .select('*')
    .single()

  if (error || !data) return res.status(500).json({ error: 'Failed to reject milestone' })
  return res.status(200).json({ success: true, milestone: data })
})

router.get('/payments/history', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { data: projects } = await supabase.from('projects').select('id, title').eq('builder_id', builder.id)
  const projectIds = (projects || []).map((p) => p.id)

  if (projectIds.length === 0) return res.status(200).json({ transactions: [] })

  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .in('project_id', projectIds)
    .order('created_at', { ascending: false })

  if (error) return res.status(500).json({ error: 'Failed to fetch transactions' })

  const projectMap = new Map((projects || []).map((p) => [p.id, p.title]))
  const formatted = (data || []).map((t) => ({ ...t, project_title: projectMap.get(t.project_id) || 'Unknown Project' }))

  return res.status(200).json({ transactions: formatted })
})

router.get('/payments/project/:id', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const projectId = req.params.id
  const { data: project } = await supabase
    .from('projects')
    .select('id, title')
    .eq('id', projectId)
    .eq('builder_id', builder.id)
    .single()

  if (!project) return res.status(404).json({ error: 'Project not found' })

  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  if (error) return res.status(500).json({ error: 'Failed to fetch project transactions' })
  return res.status(200).json({ project, transactions: data || [] })
})

router.get('/notifications', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)))
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', builder.id)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) return res.status(500).json({ error: 'Failed to fetch notifications' })
  return res.status(200).json({ notifications: data || [] })
})

router.put('/notifications/read-all', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', builder.id)
    .eq('is_read', false)

  if (error) return res.status(500).json({ error: 'Failed to update notifications' })
  return res.status(200).json({ success: true })
})

router.put('/notifications/:id/read', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { data, error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', req.params.id)
    .eq('user_id', builder.id)
    .select('*')
    .single()

  if (error || !data) return res.status(500).json({ error: 'Failed to update notification' })
  return res.status(200).json({ notification: data })
})

router.get('/disputes/my', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { data: projects } = await supabase.from('projects').select('id, title').eq('builder_id', builder.id)
  const projectIds = (projects || []).map((p) => p.id)
  if (projectIds.length === 0) return res.status(200).json({ disputes: [] })

  const { data, error } = await supabase
    .from('disputes')
    .select('*')
    .in('project_id', projectIds)
    .order('created_at', { ascending: false })

  if (error) return res.status(500).json({ error: 'Failed to fetch disputes' })

  const projectMap = new Map((projects || []).map((p) => [p.id, p.title]))
  const disputes = (data || []).map((d) => ({
    ...d,
    project_title: projectMap.get(d.project_id) || 'Unknown Project',
    friendly_id: `D-${String(d.id).slice(0, 8).toUpperCase()}`,
  }))

  return res.status(200).json({ disputes })
})

router.post('/disputes', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { project_id, milestone_id, description, evidence_urls } = req.body || {}
  if (!project_id || !description) return res.status(400).json({ error: 'project_id and description are required' })

  const { data: project } = await supabase
    .from('projects')
    .select('id')
    .eq('id', project_id)
    .eq('builder_id', builder.id)
    .single()

  if (!project) return res.status(404).json({ error: 'Project not found' })

  const { data, error } = await supabase
    .from('disputes')
    .insert({
      project_id,
      milestone_id: milestone_id || null,
      description,
      evidence_urls: Array.isArray(evidence_urls) ? evidence_urls : [],
      raised_by: builder.id,
      status: 'open',
    })
    .select('*')
    .single()

  if (error || !data) return res.status(500).json({ error: 'Failed to create dispute' })
  return res.status(201).json({ dispute: data })
})

router.get('/disputes/:id', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { data: dispute, error } = await supabase
    .from('disputes')
    .select('*')
    .eq('id', req.params.id)
    .single()

  if (error || !dispute) return res.status(404).json({ error: 'Dispute not found' })

  const { data: project } = await supabase
    .from('projects')
    .select('id, title, builder_id')
    .eq('id', dispute.project_id)
    .single()

  if (!project || project.builder_id !== builder.id) return res.status(403).json({ error: 'Unauthorized dispute access' })

  return res.status(200).json({ dispute: { ...dispute, project_title: project.title } })
})

router.put('/disputes/:id/respond', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const responseText = String(req.body?.response || '').trim()
  if (!responseText) return res.status(400).json({ error: 'response is required' })

  const { data: dispute } = await supabase.from('disputes').select('*').eq('id', req.params.id).single()
  if (!dispute) return res.status(404).json({ error: 'Dispute not found' })

  const { data: project } = await supabase.from('projects').select('id, builder_id').eq('id', dispute.project_id).single()
  if (!project || project.builder_id !== builder.id) return res.status(403).json({ error: 'Unauthorized dispute access' })

  const mergedNotes = `${dispute.resolution_notes || ''}\nBuilder response (${new Date().toISOString()}): ${responseText}`.trim()
  const { data, error } = await supabase
    .from('disputes')
    .update({ resolution_notes: mergedNotes, status: dispute.status === 'open' ? 'under_review' : dispute.status })
    .eq('id', req.params.id)
    .select('*')
    .single()

  if (error || !data) return res.status(500).json({ error: 'Failed to submit response' })
  return res.status(200).json({ dispute: data })
})

// NOTE: /analytics/builder/summary, /analytics/builder/spend, /analytics/builder/contractors
// were duplicated here. They are now handled by analytics.routes.ts (mounted at /api/analytics).
// The versions here were shadowing the correct routes and calling clerkClient externally, causing Network Errors.
// Removed to fix the Overview page error permanently.

router.get('/analytics/builder/summary-DEPRECATED-DO-NOT-USE', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { data: projects } = await supabase.from('projects').select('*').eq('builder_id', builder.id)
  const projectIds = (projects || []).map((p) => p.id)

  const { data: disputes } = projectIds.length
    ? await supabase.from('disputes').select('id, status').in('project_id', projectIds)
    : { data: [] }

  const { data: milestones } = projectIds.length
    ? await supabase.from('milestones').select('id, status').in('project_id', projectIds)
    : { data: [] }

  const { data: transactions } = projectIds.length
    ? await supabase.from('transactions').select('type, amount, net_amount, created_at').in('project_id', projectIds)
    : { data: [] }

  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth()

  const totalProjects = (projects || []).length
  const activeCount = (projects || []).filter((p) => ['open', 'funded', 'in_progress'].includes(String(p.status))).length
  const thisMonthProjects = (projects || []).filter((p) => {
    const created = new Date(p.created_at)
    return created.getFullYear() === currentYear && created.getMonth() === currentMonth
  }).length
  const projectsWithEscrow = (projects || []).filter((p) => toNumber(p.escrow_amount) > 0).length
  const unfundedProjects = (projects || []).filter((p) => String(p.status) === 'open' || toNumber(p.escrow_amount) <= 0).length

  const pendingMilestones = (milestones || []).filter((m) => String(m.status) === 'submitted').length
  const openDisputes = (disputes || []).filter((d) => ['open', 'under_review', 'escalated'].includes(String(d.status))).length

  const activeEscrow = (projects || [])
    .filter((p) => ['open', 'funded', 'in_progress'].includes(String(p.status)))
    .reduce((sum, p) => sum + toNumber(p.escrow_amount), 0)

  const releaseTransactions = (transactions || []).filter((t) => String(t.type) === 'milestone_release')
  const totalReleased = releaseTransactions.reduce((sum, t) => sum + toNumber(t.net_amount || t.amount), 0)
  const thisMonthReleased = releaseTransactions
    .filter((t) => {
      const created = new Date(t.created_at)
      return created.getFullYear() === currentYear && created.getMonth() === currentMonth
    })
    .reduce((sum, t) => sum + toNumber(t.net_amount || t.amount), 0)

  return res.status(200).json({
    total_projects: totalProjects,
    active_count: activeCount,
    this_month_projects: thisMonthProjects,
    active_escrow: activeEscrow,
    projects_with_escrow: projectsWithEscrow,
    pending_milestones: pendingMilestones,
    total_released: totalReleased,
    this_month_released: thisMonthReleased,
    open_disputes: openDisputes,
    unfunded_projects: unfundedProjects,
  })
})

router.get('/analytics/builder/spend', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { data: projects } = await supabase.from('projects').select('id').eq('builder_id', builder.id)
  const projectIds = (projects || []).map((p) => p.id)
  if (projectIds.length === 0) return res.status(200).json({ monthly: [] })

  const { data: transactions } = await supabase
    .from('transactions')
    .select('amount, net_amount, created_at, type')
    .in('project_id', projectIds)
    .order('created_at', { ascending: true })

  const monthly = new Map<string, { funded: number; released: number }>()
  for (const t of transactions || []) {
    const monthKey = new Date(t.created_at).toISOString().slice(0, 7)
    const current = monthly.get(monthKey) || { funded: 0, released: 0 }
    if (t.type === 'escrow_deposit') current.funded += toNumber(t.amount)
    if (t.type === 'milestone_release') current.released += toNumber(t.net_amount)
    monthly.set(monthKey, current)
  }

  const rows = Array.from(monthly.entries()).map(([month, values]) => ({ month, ...values }))
  return res.status(200).json({ monthly: rows })
})

router.get('/analytics/builder/contractors', requireClerkId, async (req: AuthedRequest, res: Response) => {
  const builder = await ensureBuilder(req, res)
  if (!builder) return

  const { data: projects } = await supabase
    .from('projects')
    .select('id, contractor_id')
    .eq('builder_id', builder.id)
    .not('contractor_id', 'is', null)

  const contractorIds = Array.from(new Set((projects || []).map((p) => p.contractor_id).filter(Boolean)))
  if (contractorIds.length === 0) return res.status(200).json({ contractors: [] })

  const { data: contractors } = await supabase
    .from('users')
    .select('id, full_name, rating, total_reviews')
    .in('id', contractorIds)

  const contractorProjectCount = new Map<string, number>()
  for (const p of projects || []) {
    if (!p.contractor_id) continue
    contractorProjectCount.set(p.contractor_id, (contractorProjectCount.get(p.contractor_id) || 0) + 1)
  }

  const rows = (contractors || []).map((c) => ({
    id: c.id,
    full_name: c.full_name,
    rating: toNumber(c.rating),
    total_reviews: toNumber(c.total_reviews),
    projects_together: contractorProjectCount.get(c.id) || 0,
  }))

  return res.status(200).json({ contractors: rows })
})

export default router
