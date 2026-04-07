import { Router, type NextFunction, type Request, type Response } from 'express'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'
import { logAudit } from '../services/audit.service.js'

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
        title: 'Payment Released! ',
        message: `${formatCompactInr(netAmount)} has been released for "${milestone.title}"`,
        type: 'payment',
        action_url: `/contractor/projects/${milestone.project_id}`,
      })
    }

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: 'builder',
        action: 'MILESTONE_APPROVED',
        target_type: 'milestone',
        target_id: milestone.id,
        details: {
          project_id: milestone.project_id,
          gross_amount: grossAmount,
          net_amount: netAmount,
          tds_amount: tdsAmount,
          platform_fee: platformFee,
        },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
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

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: 'builder',
        action: 'MILESTONE_REJECTED',
        target_type: 'milestone',
        target_id: milestone.id,
        details: { project_id: milestone.project_id, reason: String(reason).trim() },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
    }

    return res.json({ success: true })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

// GET /api/milestones/:id/details — for contractor submit proof page
router.get('/milestones/:id/details', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    const { data: milestone, error } = await supabase
      .from('milestones')
      .select(`
        id, title, description, amount, sequence_order, deadline,
        status, submitted_at, proof_url, proof_description, rejection_reason,
        project:projects!project_id(
          id, title, city, project_type, status, contractor_id,
          builder:users!builder_id(full_name)
        )
      `)
      .eq('id', id)
      .single()

    if (error || !milestone) return res.status(404).json({ error: 'Milestone not found' })

    const project = milestone.project as any
    if (project?.contractor_id !== dbUser.id) {
      return res.status(403).json({ error: 'Not authorized' })
    }

    return res.json({
      ...milestone,
      project_title: project?.title,
      project_city: project?.city,
      project_type: project?.project_type,
      project_status: project?.status,
      builder_name: project?.builder?.full_name ? String(project.builder.full_name).split(' ')[0] : 'Builder',
      net_amount: Number(milestone.amount) * 0.965,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// PUT /api/milestones/:id/submit — contractor submits proof
router.put('/milestones/:id/submit', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params
    const { proof_description, proof_urls, video_url, document_urls } = req.body

    if (!proof_description || String(proof_description).length < 50) {
      return res.status(400).json({ error: 'Proof description must be at least 50 characters' })
    }
    if (!proof_urls || !Array.isArray(proof_urls) || proof_urls.length === 0) {
      return res.status(400).json({ error: 'At least one photo is required' })
    }

    const { data: milestone } = await supabase
      .from('milestones')
      .select('id, project_id, title, status, sequence_order')
      .eq('id', id)
      .single()

    if (!milestone) return res.status(404).json({ error: 'Milestone not found' })

    // Verify contractor owns this project
    const { data: project } = await supabase
      .from('projects')
      .select('id, title, contractor_id, builder_id, status')
      .eq('id', milestone.project_id)
      .single()

    if (!project || project.contractor_id !== dbUser.id) {
      return res.status(403).json({ error: 'Not authorized to submit this milestone' })
    }

    if (milestone.status !== 'pending') {
      return res.status(400).json({ error: `Milestone cannot be submitted in status: ${milestone.status}` })
    }

    // Verify previous milestones are paid (if not first)
    if (milestone.sequence_order > 1) {
      const { data: prevMilestone } = await supabase
        .from('milestones')
        .select('status')
        .eq('project_id', milestone.project_id)
        .eq('sequence_order', milestone.sequence_order - 1)
        .single()
      if (!prevMilestone || prevMilestone.status !== 'paid') {
        return res.status(400).json({ error: 'Previous milestone must be paid before submitting this one' })
      }
    }

    // Update milestone
    const { error: updateError } = await supabase
      .from('milestones')
      .update({
        status: 'submitted',
        proof_url: proof_urls[0],
        proof_description: String(proof_description).trim(),
        submitted_at: new Date().toISOString(),
        rejection_reason: null,
      })
      .eq('id', id)

    if (updateError) throw updateError

    // Store all proof files
    if (proof_urls.length > 0) {
      const proofFiles = proof_urls.map((url: string) => ({
        milestone_id: id,
        file_url: url,
        file_type: 'image',
      }))
      await supabase.from('milestone_proof_files').insert(proofFiles).select()
    }

    // Update project status
    await supabase
      .from('projects')
      .update({ status: 'in_progress' })
      .eq('id', milestone.project_id)
      .eq('status', 'funded')

    // Notify builder
    await supabase.from('notifications').insert({
      user_id: project.builder_id,
      title: 'Milestone Submitted for Review ',
      message: `${dbUser.full_name} has submitted proof for "${milestone.title}" on ${project.title}`,
      type: 'milestone',
      action_url: `/builder/projects/${milestone.project_id}?tab=milestones`,
      is_read: false,
    })

    try {
      await logAudit({
        actor_id: dbUser.id,
        actor_role: 'contractor',
        action: 'MILESTONE_SUBMITTED',
        target_type: 'milestone',
        target_id: milestone.id,
        details: { project_id: milestone.project_id, proof_count: proof_urls.length },
        ip_address: req.ip || (req.headers['x-forwarded-for'] as string),
      })
    } catch {
      // audit failures must never block primary flow
    }

    return res.json({ success: true })
  } catch (err: any) {
    console.error('PUT /api/milestones/:id/submit error:', err)
    return res.status(500).json({ error: err.message })
  }
})

export default router

