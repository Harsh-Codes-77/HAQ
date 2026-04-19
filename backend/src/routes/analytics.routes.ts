import { Router, type NextFunction, type Request, type Response } from 'express'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

const router = Router()
type AuthedRequest = Request & { clerkUserId?: string }

const getAuth = (req: Request) => {
  const rawAuth = String(req.headers.authorization || '').trim()
  if (!rawAuth) return { userId: null }

  if (rawAuth.toLowerCase().startsWith('bearer ')) {
    const token = rawAuth.slice(7).trim()
    return { userId: token || null }
  }

  return { userId: rawAuth }
}

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
}

// GET /api/analytics/builder/summary — existing (referenced in useBuilderSummary)
router.get('/builder/summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects } = await supabase
      .from('projects')
      .select('id, status, escrow_amount, created_at')
      .eq('builder_id', dbUser.id)

    const projectList = projects || []
    const projectIds = projectList.map((p: any) => p.id)

    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()

    const { data: txns } = projectIds.length
      ? await supabase
          .from('transactions')
          .select('type, amount, net_amount, status, created_at')
          .in('project_id', projectIds)
          .eq('status', 'completed')
      : { data: [] }

    const { data: milestones } = projectIds.length
      ? await supabase
          .from('milestones')
          .select('id, status')
          .in('project_id', projectIds)
      : { data: [] }

    const { data: disputes } = projectIds.length
      ? await supabase
          .from('disputes')
          .select('id, status')
          .in('project_id', projectIds)
          .eq('status', 'open')
      : { data: [] }

    const allTxns = txns || []
    const allMilestones = milestones || []

    const totalReleased = allTxns
      .filter((t: any) => t.type === 'milestone_release')
      .reduce((s: number, t: any) => s + Number(t.net_amount || 0), 0)

    const thisMonthReleased = allTxns
      .filter((t: any) => t.type === 'milestone_release' && t.created_at >= monthStart)
      .reduce((s: number, t: any) => s + Number(t.net_amount || 0), 0)

    const activeEscrow = projectList
      .filter((p: any) => ['funded', 'in_progress'].includes(p.status))
      .reduce((s: number, p: any) => s + Number(p.escrow_amount || 0), 0)

    return res.json({
      total_projects: projectList.length,
      active_count: projectList.filter((p: any) => p.status === 'in_progress').length,
      this_month_projects: projectList.filter((p: any) => p.created_at >= monthStart).length,
      active_escrow: activeEscrow,
      projects_with_escrow: projectList.filter((p: any) => Number(p.escrow_amount) > 0).length,
      pending_milestones: allMilestones.filter((m: any) => m.status === 'submitted').length,
      total_released: totalReleased,
      this_month_released: thisMonthReleased,
      open_disputes: (disputes || []).length,
      unfunded_projects: projectList.filter((p: any) => p.status === 'open' && Number(p.escrow_amount || 0) === 0).length,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// GET /api/analytics/builder/monthly-cashflow
router.get('/builder/monthly-cashflow', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects } = await supabase
      .from('projects')
      .select('id')
      .eq('builder_id', dbUser.id)

    const projectIds = (projects || []).map((p: any) => p.id)
    if (projectIds.length === 0) return res.json({ months: [] })

    const now = new Date()
    const months = []

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const monthStart = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
      const monthEnd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${lastDay}T23:59:59`
      const monthLabel = d.toLocaleString('default', { month: 'short', year: '2-digit' })

      const [{ data: deposits }, { data: releases }] = await Promise.all([
        supabase
          .from('escrow_funding_requests')
          .select('amount')
          .in('project_id', projectIds)
          .eq('status', 'verified')
          .gte('created_at', monthStart)
          .lte('created_at', monthEnd),
        supabase
          .from('transactions')
          .select('amount')
          .in('project_id', projectIds)
          .eq('type', 'milestone_release')
          .eq('status', 'completed')
          .gte('created_at', monthStart)
          .lte('created_at', monthEnd),
      ])

      months.push({
        month: monthLabel,
        funded: (deposits || []).reduce((s: number, d: any) => s + Number(d.amount || 0), 0),
        released: (releases || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0),
      })
    }

    return res.json({ months })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// GET /api/analytics/contractor/summary
router.get('/contractor/summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects } = await supabase
      .from('projects')
      .select('id, status')
      .eq('contractor_id', dbUser.id)

    const allProjects = projects || []
    const projectIds = allProjects.map((p: any) => p.id)
    const activeProjects = allProjects.filter((p: any) => ['funded', 'in_progress'].includes(p.status)).length

    let pendingApproval = 0
    if (projectIds.length > 0) {
      const { data: milestones } = await supabase
        .from('milestones')
        .select('id, status')
        .in('project_id', projectIds)
      pendingApproval = (milestones || []).filter((m: any) => m.status === 'submitted').length
    }

    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()

    const { data: payments } = await supabase
      .from('transactions')
      .select('net_amount, created_at')
      .eq('to_user_id', dbUser.id)
      .eq('type', 'milestone_release')
      .eq('status', 'completed')

    const allPayments = payments || []
    const totalEarned = allPayments.reduce((s: number, p: any) => s + Number(p.net_amount || 0), 0)
    const thisMonthEarned = allPayments
      .filter((p: any) => p.created_at >= monthStart)
      .reduce((s: number, p: any) => s + Number(p.net_amount || 0), 0)

    const profileFields = [
      !!dbUser.full_name, !!dbUser.city, !!dbUser.bio,
      !!dbUser.gst_number, !!dbUser.aadhaar_verified,
      (dbUser.specializations?.length || 0) > 0,
      !!dbUser.profile_photo_url,
    ]
    const profileCompletion = Math.round((profileFields.filter(Boolean).length / profileFields.length) * 100)

    return res.json({
      active_projects: activeProjects,
      total_earned: totalEarned,
      this_month_earned: thisMonthEarned,
      pending_approval: pendingApproval,
      profile_completion: profileCompletion,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// GET /api/analytics/contractor/earnings-summary
router.get('/contractor/earnings-summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects } = await supabase
      .from('projects')
      .select('id, title, total_amount')
      .eq('contractor_id', dbUser.id)

    const projectIds = (projects || []).map((p: any) => p.id)

    const { data: payments } = await supabase
      .from('transactions')
      .select('net_amount, amount, tds_amount, created_at, project_id, status')
      .eq('to_user_id', dbUser.id)
      .eq('type', 'milestone_release')

    const allPayments = payments || []
    const completedPayments = allPayments.filter((p: any) => p.status === 'completed')
    const pendingPayments = allPayments.filter((p: any) => p.status !== 'completed')

    const totalEarned = completedPayments.reduce((s: number, p: any) => s + Number(p.net_amount || 0), 0)
    const totalTds = completedPayments.reduce((s: number, p: any) => s + Number(p.tds_amount || 0), 0)
    const pendingRelease = pendingPayments.reduce((s: number, p: any) => s + Number(p.net_amount || 0), 0)

    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
    const thisMonthEarned = completedPayments
      .filter((p: any) => p.created_at >= monthStart)
      .reduce((s: number, p: any) => s + Number(p.net_amount || 0), 0)

    // Monthly chart data (last 6 months)
    const months = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const mStart = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
      const mEnd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${lastDay}T23:59:59`
      const label = d.toLocaleString('default', { month: 'short', year: '2-digit' })
      const earned = completedPayments
        .filter((p: any) => p.created_at >= mStart && p.created_at <= mEnd)
        .reduce((s: number, p: any) => s + Number(p.net_amount || 0), 0)
      months.push({ month: label, earnings: earned })
    }

    // Per-project breakdown
    const projectBreakdown = (projects || []).map((proj: any) => {
      const projPayments = completedPayments.filter((p: any) => p.project_id === proj.id)
      const received = projPayments.reduce((s: number, p: any) => s + Number(p.net_amount || 0), 0)
      return {
        project_id: proj.id,
        project_title: proj.title,
        total_value: proj.total_amount,
        received,
        pending: Number(proj.total_amount) - received,
      }
    })

    return res.json({
      total_earned: totalEarned,
      this_month_earned: thisMonthEarned,
      pending_release: pendingRelease,
      tds_deducted: totalTds,
      months,
      project_breakdown: projectBreakdown,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

export default router

