import { Router, type NextFunction, type Request, type Response } from 'express'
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

export default router
