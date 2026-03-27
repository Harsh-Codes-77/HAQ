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

router.get('/milestones/project/:projectId', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { projectId } = req.params

    const { data: project } = await supabase
      .from('projects')
      .select('id, builder_id')
      .eq('id', projectId)
      .eq('builder_id', dbUser.id)
      .single()

    if (!project) return res.status(404).json({ error: 'Project not found' })

    const { data: milestones, error } = await supabase
      .from('milestones')
      .select('*')
      .eq('project_id', projectId)
      .order('sequence_order', { ascending: true })

    if (error) return res.status(500).json({ error: error.message })

    return res.json({ milestones: milestones || [] })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.put('/milestones/:id/approve', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    const { data: milestone } = await supabase
      .from('milestones')
      .select('id, project_id, title, amount, status, projects!inner(builder_id, contractor_id)')
      .eq('id', id)
      .single()

    if (!milestone) return res.status(404).json({ error: 'Milestone not found' })

    const projectMeta = milestone.projects as unknown as { builder_id: string; contractor_id: string | null }

    if (projectMeta.builder_id !== dbUser.id) {
      return res.status(403).json({ error: 'Not authorized' })
    }

    if (milestone.status !== 'submitted') {
      return res.status(400).json({ error: 'Milestone is not in submitted state' })
    }

    const grossAmount = Number(milestone.amount || 0)
    const tdsRate = 0.01
    const platformFeeRate = 0.025
    const tdsAmount = Math.round(grossAmount * tdsRate)
    const platformFee = Math.round(grossAmount * platformFeeRate)
    const netAmount = grossAmount - tdsAmount - platformFee

    const { error: milestoneError } = await supabase
      .from('milestones')
      .update({
        status: 'paid',
        approved_at: new Date().toISOString(),
        paid_at: new Date().toISOString(),
      })
      .eq('id', id)

    if (milestoneError) throw milestoneError

    await supabase.from('transactions').insert({
      project_id: milestone.project_id,
      milestone_id: milestone.id,
      from_user_id: dbUser.id,
      to_user_id: projectMeta.contractor_id,
      amount: grossAmount,
      platform_fee: platformFee,
      net_amount: netAmount,
      tds_amount: tdsAmount,
      type: 'milestone_release',
      status: 'completed',
    })

    if (projectMeta.contractor_id) {
      await supabase.from('notifications').insert({
        user_id: projectMeta.contractor_id,
        title: 'Payment Released! 💰',
        message: `₹${netAmount.toLocaleString('en-IN')} has been released for "${milestone.title}"`,
        type: 'payment',
        action_url: `/contractor/projects/${milestone.project_id}`,
      })
    }

    const { data: remainingMilestones } = await supabase
      .from('milestones')
      .select('status')
      .eq('project_id', milestone.project_id)
      .neq('status', 'paid')

    if (remainingMilestones && remainingMilestones.length === 0) {
      await supabase.from('projects').update({ status: 'completed' }).eq('id', milestone.project_id)
    }

    return res.json({
      success: true,
      gross_amount: grossAmount,
      net_amount: netAmount,
      tds_amount: tdsAmount,
      platform_fee: platformFee,
    })
  } catch (err: any) {
    console.error('Milestone approve error:', err)
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.put('/milestones/:id/reject', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params
    const { reason } = req.body || {}

    if (!reason || String(reason).trim().length < 20) {
      return res.status(400).json({ error: 'Rejection reason must be at least 20 characters' })
    }

    const { data: milestone } = await supabase
      .from('milestones')
      .select('id, project_id, title, status, projects!inner(builder_id, contractor_id)')
      .eq('id', id)
      .single()

    if (!milestone) return res.status(404).json({ error: 'Milestone not found' })

    const projectMeta = milestone.projects as unknown as { builder_id: string; contractor_id: string | null }

    if (projectMeta.builder_id !== dbUser.id) {
      return res.status(403).json({ error: 'Not authorized' })
    }

    if (milestone.status !== 'submitted') {
      return res.status(400).json({ error: 'Can only reject submitted milestones' })
    }

    await supabase
      .from('milestones')
      .update({
        status: 'pending',
        rejection_reason: String(reason).trim(),
        submitted_at: null,
        proof_url: null,
        proof_description: null,
      })
      .eq('id', id)

    if (projectMeta.contractor_id) {
      await supabase.from('notifications').insert({
        user_id: projectMeta.contractor_id,
        title: 'Milestone Rejected',
        message: `"${milestone.title}" was rejected. Reason: ${String(reason).trim()}. Please review and resubmit.`,
        type: 'milestone',
        action_url: `/contractor/projects/${milestone.project_id}`,
      })
    }

    return res.json({ success: true })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

export default router
