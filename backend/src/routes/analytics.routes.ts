import { Router, type NextFunction, type Request, type Response } from 'express'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

const router = Router()
type AuthedRequest = Request & { clerkUserId?: string }

const getAuth = (req: Request) => ({ userId: req.headers.authorization?.split(' ')[1] || null })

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

export default router
