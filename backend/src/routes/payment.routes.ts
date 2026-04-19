import { Router, type NextFunction, type Request, type Response } from 'express'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

const router = Router()

type AuthedRequest = Request & { clerkUserId?: string }

const getAuth = (req: Request) => {
  const rawAuth = String(req.headers.authorization || '').trim()
  if (!rawAuth) return { userId: null }

  const value = rawAuth.toLowerCase().startsWith('bearer ')
    ? rawAuth.slice(7).trim()
    : rawAuth

  if (!value || value === 'undefined' || value === 'null') {
    return { userId: null }
  }

  return { userId: value }
}

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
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

// ─── EXISTING ROUTES ──────────────────────────────────────────────────────────

router.get('/payments/project/:id/summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    const { data: project } = await supabase
      .from('projects')
      .select('id, total_amount, escrow_amount')
      .eq('id', id)
      .eq('builder_id', dbUser.id)
      .single()

    if (!project) return res.status(404).json({ error: 'Project not found' })

    const { data: transactions } = await supabase
      .from('transactions')
      .select('type, amount, platform_fee, tds_amount, net_amount, status')
      .eq('project_id', id)

    const txns = transactions || []

    const totalReleased = txns
      .filter((t: any) => t.type === 'milestone_release' && t.status === 'completed')
      .reduce((sum: number, t: any) => sum + Number(t.amount || 0), 0)

    const totalFees = txns
      .filter((t: any) => t.type === 'milestone_release')
      .reduce((sum: number, t: any) => sum + Number(t.platform_fee || 0), 0)

    const totalTds = txns
      .filter((t: any) => t.type === 'milestone_release')
      .reduce((sum: number, t: any) => sum + Number(t.tds_amount || 0), 0)

    return res.json({
      total_deposited: Number(project.escrow_amount || 0),
      total_released: totalReleased,
      platform_fees: totalFees,
      tds_deducted: totalTds,
      balance: Number(project.escrow_amount || 0) - totalReleased,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.get('/payments/project/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    const { data: project } = await supabase
      .from('projects')
      .select('id, title, builder_id')
      .eq('id', id)
      .eq('builder_id', dbUser.id)
      .single()

    if (!project) return res.status(404).json({ error: 'Project not found' })

    const { data: transactions, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('project_id', id)
      .order('created_at', { ascending: false })

    if (error) return res.status(500).json({ error: error.message })

    return res.json({ project, transactions: transactions || [] })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

// ─── NEW ROUTES ───────────────────────────────────────────────────────────────

// GET /api/payments/escrow-summary
router.get('/payments/escrow-summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects } = await supabase
      .from('projects')
      .select('id, status, escrow_amount')
      .eq('builder_id', dbUser.id)

    const projectList = projects || []
    const projectIds = projectList.map((p: any) => p.id)

    const { data: txns } = projectIds.length
      ? await supabase
          .from('transactions')
          .select('type, amount, platform_fee, net_amount, tds_amount, status')
          .in('project_id', projectIds)
          .eq('status', 'completed')
      : { data: [] }

    const transactions = txns || []

    const totalInEscrow = projectList
      .filter((p: any) => ['funded', 'in_progress', 'open'].includes(p.status))
      .reduce((sum: number, p: any) => sum + Number(p.escrow_amount || 0), 0)

    const releases = transactions.filter((t: any) => t.type === 'milestone_release')

    const totalReleased = releases.reduce((sum: number, t: any) => sum + Number(t.amount || 0), 0)
    const totalFees = releases.reduce((sum: number, t: any) => sum + Number(t.platform_fee || 0), 0)
    const totalTds = releases.reduce((sum: number, t: any) => sum + Number(t.tds_amount || 0), 0)
    const netPaid = releases.reduce((sum: number, t: any) => sum + Number(t.net_amount || 0), 0)

    return res.json({
      total_in_escrow: totalInEscrow,
      total_released: totalReleased,
      total_fees: totalFees,
      total_tds: totalTds,
      net_paid: netPaid,
      projects_count: projectList.filter((p: any) => Number(p.escrow_amount) > 0).length,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// GET /api/payments/projects-escrow
router.get('/payments/projects-escrow', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects, error } = await supabase
      .from('projects')
      .select(`
        id, title, status, total_amount, escrow_amount, contractor_id,
        contractor:users!projects_contractor_id_fkey(full_name),
        milestones(id, status, amount)
      `)
      .eq('builder_id', dbUser.id)
      .in('status', ['open', 'funded', 'in_progress', 'completed'])
      .order('created_at', { ascending: false })

    if (error) throw error

    const enriched = (projects || []).map((p: any) => {
      const milestones = p.milestones || []
      const completedMs = milestones.filter((m: any) => m.status === 'paid').length
      const paidAmount = milestones
        .filter((m: any) => m.status === 'paid')
        .reduce((sum: number, m: any) => sum + Number(m.amount || 0), 0)
      const escrow = Number(p.escrow_amount || 0)

      return {
        id: p.id,
        title: p.title,
        status: p.status,
        total_amount: Number(p.total_amount || 0),
        escrow_amount: escrow,
        released: paidAmount,
        balance: escrow - paidAmount,
        contractor_name: p.contractor?.full_name || null,
        total_milestones: milestones.length,
        completed_milestones: completedMs,
      }
    })

    return res.json({ projects: enriched })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// GET /api/payments/transactions
router.get('/payments/transactions', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const {
      project_id = 'all',
      type = 'all',
      from_date = '',
      to_date = '',
      page = '1',
      limit = '20',
    } = req.query as Record<string, string>

    const pageNum = Math.max(1, parseInt(page) || 1)
    const limitNum = Math.min(50, Math.max(1, parseInt(limit) || 20))
    const offset = (pageNum - 1) * limitNum

    const { data: builderProjects } = await supabase
      .from('projects')
      .select('id, title')
      .eq('builder_id', dbUser.id)

    const projectIds = (builderProjects || []).map((p: any) => p.id)
    if (projectIds.length === 0) {
      return res.json({ transactions: [], total: 0, page: 1, total_pages: 0, projects: [] })
    }

    let query = supabase
      .from('transactions')
      .select(
        `id, type, amount, platform_fee, net_amount, tds_amount, status, created_at, project_id,
         milestone:milestones!milestone_id(title, sequence_order),
         to_user:users!to_user_id(full_name)`,
        { count: 'exact' },
      )
      .in('project_id', projectIds)

    if (project_id && project_id !== 'all') query = query.eq('project_id', project_id)
    if (type && type !== 'all') query = query.eq('type', type)
    if (from_date) query = query.gte('created_at', from_date)
    if (to_date) query = query.lte('created_at', `${to_date}T23:59:59`)

    query = query.order('created_at', { ascending: false }).range(offset, offset + limitNum - 1)

    const { data: txns, count, error } = await query
    if (error) throw error

    const projectMap = Object.fromEntries((builderProjects || []).map((p: any) => [p.id, p.title]))

    const enriched = (txns || []).map((t: any) => ({
      ...t,
      project_title: projectMap[t.project_id] || 'Unknown',
      milestone_title: t.milestone?.title || null,
      milestone_order: t.milestone?.sequence_order || null,
      contractor_name: t.to_user?.full_name || null,
    }))

    return res.json({
      transactions: enriched,
      total: count || 0,
      page: pageNum,
      total_pages: Math.ceil((count || 0) / limitNum),
      projects: builderProjects || [],
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// GET /api/payments/tds-summary
router.get('/payments/tds-summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { fy = '' } = req.query as Record<string, string>

    const now = new Date()
    const currentFYStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
    let fyStart = currentFYStart
    if (fy && fy.includes('-')) {
      const fyPrefix = fy.split('-')[0] || ''
      const parsedFY = Number.parseInt(fyPrefix, 10)
      if (Number.isFinite(parsedFY)) {
        fyStart = parsedFY
      }
    }

    const fyStartDate = `${fyStart}-04-01`
    const fyEndDate = `${fyStart + 1}-03-31T23:59:59`

    const { data: projects } = await supabase
      .from('projects')
      .select('id')
      .eq('builder_id', dbUser.id)

    const projectIds = (projects || []).map((p: any) => p.id)
    if (projectIds.length === 0) {
      return res.json({
        contractors: [],
        total_tds: 0,
        total_payments: 0,
        fy: `${fyStart}-${String(fyStart + 1).slice(-2)}`,
      })
    }

    const { data: txns } = await supabase
      .from('transactions')
      .select(`amount, tds_amount, net_amount, project_id, contractor:users!to_user_id(id, full_name, gst_number)`)
      .in('project_id', projectIds)
      .eq('type', 'milestone_release')
      .eq('status', 'completed')
      .gte('created_at', fyStartDate)
      .lte('created_at', fyEndDate)

    const contractorMap: Record<string, any> = {}
    ;(txns || []).forEach((t: any) => {
      const cId = t.contractor?.id
      if (!cId) return
      if (!contractorMap[cId]) {
        contractorMap[cId] = {
          contractor_id: cId,
          contractor_name: t.contractor?.full_name || 'Unknown',
          pan_verified: !!t.contractor?.gst_number,
          total_paid: 0,
          tds_deducted: 0,
          payment_count: 0,
        }
      }
      contractorMap[cId].total_paid += Number(t.amount || 0)
      contractorMap[cId].tds_deducted += Number(t.tds_amount || 0)
      contractorMap[cId].payment_count += 1
    })

    const contractors = Object.values(contractorMap)
    const totalTds = contractors.reduce((sum, c) => sum + c.tds_deducted, 0)

    return res.json({
      contractors,
      total_tds: totalTds,
      total_payments: contractors.reduce((sum, c) => sum + c.payment_count, 0),
      fy: `${fyStart}-${String(fyStart + 1).slice(-2)}`,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// POST /api/payments/fund-escrow-request
router.post('/payments/fund-escrow-request', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { project_id, amount, utr_number, screenshot_url } = req.body

    if (!project_id || !amount || !utr_number || !screenshot_url) {
      return res.status(400).json({ error: 'project_id, amount, utr_number, and screenshot_url are required' })
    }
    if (Number(amount) < 10000) {
      return res.status(400).json({ error: 'Minimum funding amount is ₹10,000' })
    }

    const { data: project } = await supabase
      .from('projects')
      .select('id, title, total_amount, escrow_amount')
      .eq('id', project_id)
      .eq('builder_id', dbUser.id)
      .single()

    if (!project) return res.status(404).json({ error: 'Project not found' })

    const { data: existing } = await supabase
      .from('escrow_funding_requests')
      .select('id')
      .eq('utr_number', utr_number.trim().toUpperCase())
      .maybeSingle()

    if (existing) {
      return res.status(400).json({ error: 'This UTR number has already been submitted. Contact support if this is an error.' })
    }

    const { data: request, error } = await supabase
      .from('escrow_funding_requests')
      .insert({
        project_id,
        builder_id: dbUser.id,
        amount: parseFloat(amount),
        utr_number: utr_number.trim().toUpperCase(),
        screenshot_url,
        status: 'pending_verification',
      })
      .select()
      .single()

    if (error) throw error

    await supabase.from('notifications').insert({
      user_id: dbUser.id,
      title: 'Escrow Funding Request Submitted',
      message: `Your payment of ${formatCompactInr(parseFloat(amount))} for "${project.title}" is under verification. We'll update you within 2 business hours.`,
      type: 'payment',
      action_url: '/builder/payments#escrow',
      is_read: false,
    })

    console.log(`[ADMIN] New escrow funding request: ₹${amount} for project ${project_id} by ${dbUser.id}. UTR: ${utr_number}`)

    return res.json({
      success: true,
      request_id: request.id,
      message: 'Funding request submitted. Verification within 2 business hours.',
    })
  } catch (err: any) {
    console.error('fund-escrow-request error:', err)
    return res.status(500).json({ error: err.message })
  }
})

export default router
