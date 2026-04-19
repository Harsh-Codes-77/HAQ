import { Router, type NextFunction, type Request, type Response } from 'express'
import { clerkClient } from '@clerk/clerk-sdk-node'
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

const isMissingRelationError = (error: any) => {
  return error?.code === '42P01' || /relation .* does not exist/i.test(String(error?.message || ''))
}

const deriveAssignedProjectStatus = (currentStatus: string, escrowAmount: unknown) => {
  if (currentStatus !== 'open') return currentStatus
  return Number(escrowAmount || 0) > 0 ? 'funded' : 'open'
}

const splitFullName = (fullName: string) => {
  const parts = fullName.trim().split(/\s+/)
  const firstName = parts.shift() || fullName.trim()
  const lastName = parts.join(' ')
  return { firstName, lastName: lastName || undefined }
}

// ─────────────────────────────────────
// GET /api/contractor/action-items
// ─────────────────────────────────────
router.get('/action-items', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const items: any[] = []

    // Get contractor's active projects
    const { data: projects } = await supabase
      .from('projects')
      .select('id, title, status')
      .eq('contractor_id', dbUser.id)
      .in('status', ['funded', 'in_progress'])

    const projectIds = (projects || []).map((p: any) => p.id)

    if (projectIds.length > 0) {
      // 1. Milestones needing proof submission (pending, previous paid or first)
      const { data: milestones } = await supabase
        .from('milestones')
        .select('id, title, status, sequence_order, project_id, rejection_reason')
        .in('project_id', projectIds)
        .in('status', ['pending', 'rejected'])
        .order('sequence_order', { ascending: true })

      for (const m of milestones || []) {
        const project = (projects || []).find((p: any) => p.id === m.project_id)
        if (!project) continue
        if (m.status === 'rejected' && m.rejection_reason) {
          items.push({
            type: 'resubmit_milestone',
            message: `Resubmit rejected proof for "${m.title}" — ${project.title}`,
            action_url: `/contractor/milestones/submit/${m.id}`,
            priority: 'high',
          })
        } else if (m.status === 'pending') {
          // Check if previous milestone is paid (or it's the first)
          if (m.sequence_order === 1) {
            items.push({
              type: 'submit_milestone',
              message: `Submit proof for "${m.title}" — ${project.title}`,
              action_url: `/contractor/milestones/submit/${m.id}`,
              priority: 'high',
            })
          } else {
            const { data: prev } = await supabase
              .from('milestones')
              .select('status')
              .eq('project_id', m.project_id)
              .eq('sequence_order', m.sequence_order - 1)
              .single()
            if (prev?.status === 'paid') {
              items.push({
                type: 'submit_milestone',
                message: `Submit proof for "${m.title}" — ${project.title}`,
                action_url: `/contractor/milestones/submit/${m.id}`,
                priority: 'high',
              })
            }
          }
          if (items.length >= 3) break
        }
      }

      // 2. Open disputes needing contractor response
      const { data: disputes } = await supabase
        .from('disputes')
        .select('id, project_id, status')
        .in('project_id', projectIds)
        .eq('status', 'open')
      for (const d of disputes || []) {
        const project = (projects || []).find((p: any) => p.id === d.project_id)
        items.push({
          type: 'dispute',
          message: `Dispute needs your response — ${project?.title || 'project'}`,
          action_url: `/contractor/milestones`,
          priority: 'high',
        })
      }
    }

    // 3. Pending invitations count
    const { count: inviteCount } = await supabase
      .from('contractor_invitations')
      .select('id', { count: 'exact', head: true })
      .eq('contractor_id', dbUser.id)
      .eq('status', 'pending')
    if ((inviteCount || 0) > 0) {
      items.push({
        type: 'invitation',
        message: `You have ${inviteCount} project invitation${inviteCount === 1 ? '' : 's'}`,
        action_url: '/contractor/projects/invitations',
        priority: 'medium',
      })
    }

    // 4. Profile completion
    const profileFields = [
      !!dbUser.full_name, !!dbUser.city, !!dbUser.bio,
      !!dbUser.gst_number, !!dbUser.aadhaar_verified,
      (dbUser.specializations?.length || 0) > 0,
      !!dbUser.profile_photo_url,
    ]
    const profilePct = Math.round((profileFields.filter(Boolean).length / profileFields.length) * 100)
    if (profilePct < 70) {
      items.push({
        type: 'profile',
        message: `Complete your profile (${profilePct}%) to get more visibility from builders`,
        action_url: '/contractor/profile',
        priority: 'low',
      })
    }

    return res.json({ items })
  } catch (err: any) {
    console.error('GET /api/contractor/action-items error:', err)
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// GET /api/contractor/recent-activity
// ─────────────────────────────────────
router.get('/recent-activity', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects } = await supabase
      .from('projects')
      .select('id, title')
      .eq('contractor_id', dbUser.id)
    const projectIds = (projects || []).map((p: any) => p.id)

    if (projectIds.length === 0) return res.json({ activities: [] })

    const { data: txns } = await supabase
      .from('transactions')
      .select('id, amount, net_amount, type, status, created_at, project_id, milestone_id')
      .eq('to_user_id', dbUser.id)
      .order('created_at', { ascending: false })
      .limit(5)

    const { data: milestones } = await supabase
      .from('milestones')
      .select('id, title, status, submitted_at, project_id')
      .in('project_id', projectIds)
      .in('status', ['submitted', 'approved', 'paid', 'rejected'])
      .order('submitted_at', { ascending: false })
      .limit(5)

    const activities: any[] = []

    for (const txn of txns || []) {
      const project = (projects || []).find((p: any) => p.id === txn.project_id)
      activities.push({
        id: txn.id,
        date: txn.created_at,
        activity: 'Payment Received',
        project: project?.title || '—',
        amount: txn.net_amount,
        status: 'paid',
        type: 'payment',
      })
    }

    for (const m of milestones || []) {
      const project = (projects || []).find((p: any) => p.id === m.project_id)
      activities.push({
        id: m.id,
        date: m.submitted_at,
        activity: m.status === 'submitted' ? 'Milestone Submitted' : m.status === 'rejected' ? 'Milestone Rejected' : 'Milestone Approved',
        project: project?.title || '—',
        amount: null,
        status: m.status,
        type: 'milestone',
      })
    }

    activities.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())

    return res.json({ activities: activities.slice(0, 5) })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// GET /api/contractor/upcoming-milestones
// ─────────────────────────────────────
router.get('/upcoming-milestones', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: projects } = await supabase
      .from('projects')
      .select('id, title')
      .eq('contractor_id', dbUser.id)
      .in('status', ['funded', 'in_progress'])
    const projectIds = (projects || []).map((p: any) => p.id)
    if (projectIds.length === 0) return res.json({ milestones: [] })

    const { data: milestones } = await supabase
      .from('milestones')
      .select('id, title, deadline, status, project_id')
      .in('project_id', projectIds)
      .in('status', ['pending', 'paid'])
      .order('deadline', { ascending: true })
      .limit(5)

    const now = new Date()
    const result = (milestones || []).map((m: any) => {
      const project = (projects || []).find((p: any) => p.id === m.project_id)
      const daysRemaining = m.deadline
        ? Math.ceil((new Date(m.deadline).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : null
      return {
        id: m.id,
        title: m.title,
        project_title: project?.title || '—',
        deadline: m.deadline,
        days_remaining: daysRemaining,
        status: m.status,
      }
    })

    return res.json({ milestones: result })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// GET /api/contractor/projects
// ─────────────────────────────────────
router.get('/projects', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { status } = req.query as Record<string, string>

    let query = supabase
      .from('projects')
      .select(`
        id, title, city, project_type, status, total_amount,
        start_date, end_date, created_at, updated_at,
        builder:users!builder_id(full_name, city),
        milestones(id, title, amount, status, sequence_order, deadline)
      `)
      .eq('contractor_id', dbUser.id)
      .order('updated_at', { ascending: false })

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }

    const { data: projects, error } = await query
    if (error) throw error

    const result = (projects || []).map((p: any) => {
      const ms = Array.isArray(p.milestones) ? p.milestones : []
      const totalValue = ms.reduce((s: number, m: any) => s + Number(m.amount || 0), 0)
      const paidMs = ms.filter((m: any) => m.status === 'paid')
      const paidValue = paidMs.reduce((s: number, m: any) => s + Number(m.amount || 0), 0)
      const pendingValue = totalValue - paidValue

      const sorted = [...ms].sort((a: any, b: any) => a.sequence_order - b.sequence_order)
      const nextMilestone = sorted.find((m: any) => ['pending', 'submitted'].includes(m.status)) || null

      const now = new Date()
      const daysToNext = nextMilestone?.deadline
        ? Math.ceil((new Date(nextMilestone.deadline).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : null

      return {
        id: p.id,
        title: p.title,
        city: p.city,
        project_type: p.project_type,
        status: p.status,
        total_amount: p.total_amount,
        start_date: p.start_date,
        end_date: p.end_date,
        builder_name: p.builder?.full_name || 'Builder',
        builder_city: p.builder?.city,
        total_milestones: ms.length,
        completed_milestones: paidMs.length,
        my_total: totalValue,
        paid_value: paidValue,
        pending_value: pendingValue,
        next_milestone: nextMilestone ? {
          id: nextMilestone.id,
          title: nextMilestone.title,
          amount: nextMilestone.amount,
          deadline: nextMilestone.deadline,
          days_remaining: daysToNext,
          status: nextMilestone.status,
        } : null,
      }
    })

    return res.json({ projects: result })
  } catch (err: any) {
    console.error('GET /api/contractor/projects error:', err)
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// GET /api/contractor/projects/:id
// ─────────────────────────────────────
router.get('/projects/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select(`
        id, title, description, city, state, project_type, status, total_amount,
        start_date, end_date, escrow_amount, contractor_id, builder_id, updated_at, created_at,
        builder:users!builder_id(id, full_name, city, state, rating),
        milestones(id, title, description, amount, status, sequence_order, deadline, submitted_at, paid_at, rejection_reason, proof_url, proof_description)
      `)
      .eq('id', id)
      .single()

    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const isAssignedContractor = project.contractor_id === dbUser.id

    const { data: invitation } = isAssignedContractor
      ? { data: null }
      : await supabase
          .from('contractor_invitations')
          .select('id, status')
          .eq('project_id', id)
          .eq('contractor_id', dbUser.id)
          .in('status', ['pending', 'accepted'])
          .maybeSingle()

    if (!isAssignedContractor && !invitation) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const milestones = Array.isArray(project.milestones)
      ? [...project.milestones].sort((a: any, b: any) => Number(a.sequence_order || 0) - Number(b.sequence_order || 0))
      : []

    const builder = Array.isArray(project.builder) ? project.builder[0] : project.builder

    const totalMilestoneValue = milestones.reduce((sum: number, milestone: any) => sum + Number(milestone.amount || 0), 0)
    const paidMilestones = milestones.filter((milestone: any) => milestone.status === 'paid')
    const submittedMilestones = milestones.filter((milestone: any) => milestone.status === 'submitted')
    const rejectedMilestones = milestones.filter((milestone: any) => milestone.status === 'rejected')
    const pendingMilestones = milestones.filter((milestone: any) => milestone.status === 'pending')

    const paidValue = paidMilestones.reduce((sum: number, milestone: any) => sum + Number(milestone.amount || 0), 0)
    const pendingValue = Math.max(totalMilestoneValue - paidValue, 0)

    const actionableStatuses = ['pending', 'rejected', 'submitted']
    const nextMilestone = milestones.find((milestone: any) => actionableStatuses.includes(String(milestone.status || '')))
    const daysRemaining = nextMilestone?.deadline
      ? Math.ceil((new Date(nextMilestone.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      : null

    return res.json({
      id: project.id,
      title: project.title,
      description: project.description,
      city: project.city,
      state: project.state,
      project_type: project.project_type,
      status: project.status,
      total_amount: Number(project.total_amount || 0),
      start_date: project.start_date,
      end_date: project.end_date,
      escrow_amount: Number(project.escrow_amount || 0),
      builder_name: builder?.full_name || 'Builder',
      builder_city: builder?.city,
      builder_state: builder?.state,
      builder_rating: builder?.rating,
      total_milestones: milestones.length,
      completed_milestones: paidMilestones.length,
      submitted_milestones: submittedMilestones.length,
      rejected_milestones: rejectedMilestones.length,
      pending_milestones: pendingMilestones.length,
      total_milestone_value: totalMilestoneValue,
      paid_value: paidValue,
      pending_value: pendingValue,
      milestones,
      next_milestone: nextMilestone
        ? {
            id: nextMilestone.id,
            title: nextMilestone.title,
            amount: Number(nextMilestone.amount || 0),
            deadline: nextMilestone.deadline,
            days_remaining: daysRemaining,
            status: nextMilestone.status,
          }
        : null,
      access_source: isAssignedContractor ? 'assigned' : 'invited',
      invitation_id: invitation?.id || null,
      invitation_status: invitation?.status || null,
      updated_at: project.updated_at,
      created_at: project.created_at,
    })
  } catch (err: any) {
    console.error('GET /api/contractor/projects/:id error:', err)
    return res.status(500).json({ error: err.message || 'Failed to load project details' })
  }
})

// ─────────────────────────────────────
// GET /api/contractor/milestones
// ─────────────────────────────────────
router.get('/milestones', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { status = 'pending' } = req.query as Record<string, string>

    const { data: projects } = await supabase
      .from('projects')
      .select('id, title, status')
      .eq('contractor_id', dbUser.id)
    const projectIds = (projects || []).map((p: any) => p.id)
    if (projectIds.length === 0) return res.json({ milestones: [] })

    let query = supabase
      .from('milestones')
      .select('id, title, description, amount, sequence_order, deadline, status, submitted_at, rejection_reason, proof_url, proof_description, project_id')
      .in('project_id', projectIds)
      .order('sequence_order', { ascending: true })

    if (status === 'pending') {
      query = query.eq('status', 'pending').is('rejection_reason', null)
    } else if (status === 'submitted') {
      query = query.eq('status', 'submitted')
    } else if (status === 'paid') {
      query = query.eq('status', 'paid')
    } else if (status === 'rejected') {
      query = query.not('rejection_reason', 'is', null)
    }

    const { data: milestones, error } = await query
    if (error) throw error

    const now = new Date()
    const result = (milestones || []).map((m: any) => {
      const project = (projects || []).find((p: any) => p.id === m.project_id)
      const daysRemaining = m.deadline
        ? Math.ceil((new Date(m.deadline).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : null
      return {
        ...m,
        project_title: project?.title || '—',
        project_status: project?.status,
        days_remaining: daysRemaining,
        net_amount: Number(m.amount) * 0.965, // after 3.5% fees
      }
    })

    return res.json({ milestones: result })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// GET /api/contractor/invitations
// ─────────────────────────────────────
router.get('/invitations', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data, error } = await supabase
      .from('contractor_invitations')
      .select(`
        id, message, status, created_at,
        project:projects!project_id(id, title, total_amount, city, project_type, start_date, end_date, status),
        builder:users!builder_id(full_name, city)
      `)
      .eq('contractor_id', dbUser.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })

    if (error) throw error

    const invitations = (data || []).map((inv: any) => ({
      id: inv.id,
      message: inv.message,
      status: inv.status,
      created_at: inv.created_at,
      project_id: inv.project?.id,
      project_title: inv.project?.title || '—',
      project_amount: inv.project?.total_amount,
      project_city: inv.project?.city,
      project_type: inv.project?.project_type,
      project_status: inv.project?.status,
      builder_name: inv.builder?.full_name ? String(inv.builder.full_name).split(' ')[0] : 'Builder',
      builder_city: inv.builder?.city,
    }))

    return res.json({ invitations })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// PUT /api/contractor/invitations/:id/accept
// ─────────────────────────────────────
router.put('/invitations/:id/accept', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    const { data: invitation, error: invitationError } = await supabase
      .from('contractor_invitations')
      .select('id, project_id, builder_id, contractor_id, status')
      .eq('id', id)
      .eq('contractor_id', dbUser.id)
      .single()

    if (invitationError || !invitation) {
      return res.status(404).json({ error: 'Invitation not found' })
    }

    if (!['pending', 'accepted'].includes(String(invitation.status || ''))) {
      return res.status(400).json({ error: 'Invitation is no longer actionable' })
    }

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, builder_id, contractor_id, status, escrow_amount')
      .eq('id', invitation.project_id)
      .single()

    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    if (project.builder_id !== invitation.builder_id) {
      return res.status(409).json({ error: 'Invitation and project ownership mismatch' })
    }

    if (project.contractor_id && project.contractor_id !== dbUser.id) {
      return res.status(409).json({ error: 'Project has already been assigned to another contractor' })
    }

    if (['completed', 'cancelled'].includes(project.status)) {
      return res.status(400).json({ error: `Project is not assignable in status: ${project.status}` })
    }

    const nowIso = new Date().toISOString()
    const nextStatus = deriveAssignedProjectStatus(project.status, project.escrow_amount)

    const { data: updatedProject, error: updateProjectError } = await supabase
      .from('projects')
      .update({
        contractor_id: dbUser.id,
        status: nextStatus,
        updated_at: nowIso,
      })
      .eq('id', project.id)
      .select('id, title, status, contractor_id')
      .single()

    if (updateProjectError || !updatedProject) {
      return res.status(500).json({ error: 'Failed to accept invitation' })
    }

    const { error: acceptInvitationError } = await supabase
      .from('contractor_invitations')
      .update({ status: 'accepted', updated_at: nowIso })
      .eq('id', invitation.id)

    if (acceptInvitationError) {
      return res.status(500).json({ error: 'Failed to update invitation status' })
    }

    const { error: declineOthersError } = await supabase
      .from('contractor_invitations')
      .update({ status: 'declined', updated_at: nowIso })
      .eq('project_id', invitation.project_id)
      .eq('status', 'pending')
      .neq('contractor_id', dbUser.id)

    if (declineOthersError) {
      console.error('Invitation decline others sync error:', declineOthersError)
    }

    const { error: acceptApplicationError } = await supabase
      .from('contractor_applications')
      .update({ status: 'accepted', updated_at: nowIso })
      .eq('project_id', invitation.project_id)
      .eq('contractor_id', dbUser.id)
      .in('status', ['pending', 'accepted'])

    if (acceptApplicationError && !isMissingRelationError(acceptApplicationError)) {
      console.error('Invitation accept application sync error:', acceptApplicationError)
    }

    const { error: rejectApplicationsError } = await supabase
      .from('contractor_applications')
      .update({ status: 'rejected', updated_at: nowIso })
      .eq('project_id', invitation.project_id)
      .eq('status', 'pending')
      .neq('contractor_id', dbUser.id)

    if (rejectApplicationsError && !isMissingRelationError(rejectApplicationsError)) {
      console.error('Invitation reject other applications sync error:', rejectApplicationsError)
    }

    const notifications = [
      {
        user_id: invitation.builder_id,
        title: 'Invitation Accepted ',
        message: `${dbUser.full_name} accepted your invitation for "${project.title}".`,
        type: 'system',
        action_url: `/builder/projects/${project.id}`,
        is_read: false,
      },
      {
        user_id: dbUser.id,
        title: 'Project Joined',
        message: `You are now assigned to "${project.title}".`,
        type: 'system',
        action_url: `/contractor/projects/${project.id}`,
        is_read: false,
      },
    ]

    const { error: notificationError } = await supabase.from('notifications').insert(notifications)
    if (notificationError) {
      console.error('Invitation accept notifications error:', notificationError)
    }

    return res.json({
      success: true,
      invitation_id: invitation.id,
      project_id: updatedProject.id,
      contractor_id: updatedProject.contractor_id,
      project_status: updatedProject.status,
    })
  } catch (err: any) {
    console.error('PUT /api/contractor/invitations/:id/accept error:', err)
    return res.status(500).json({ error: err.message || 'Failed to accept invitation' })
  }
})

// ─────────────────────────────────────
// PUT /api/contractor/invitations/:id/decline
// ─────────────────────────────────────
router.put('/invitations/:id/decline', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { id } = req.params

    const { data: inv } = await supabase
      .from('contractor_invitations')
      .select('id, builder_id, project_id')
      .eq('id', id)
      .eq('contractor_id', dbUser.id)
      .single()

    if (!inv) return res.status(404).json({ error: 'Invitation not found' })

    await supabase
      .from('contractor_invitations')
      .update({ status: 'declined', updated_at: new Date().toISOString() })
      .eq('id', id)

    return res.json({ success: true })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// GET /api/contractor/applications
// ─────────────────────────────────────
router.get('/applications', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data, error } = await supabase
      .from('contractor_applications')
      .select(`
        id, cover_message, status, created_at, can_meet_deadline, accepts_rates,
        project:projects!project_id(id, title, city, total_amount, project_type, status)
      `)
      .eq('contractor_id', dbUser.id)
      .order('created_at', { ascending: false })

    if (error) throw error

    const applications = (data || []).map((app: any) => ({
      id: app.id,
      status: app.status,
      created_at: app.created_at,
      project_id: app.project?.id,
      project_title: app.project?.title || '—',
      project_city: app.project?.city,
      project_amount: app.project?.total_amount,
      project_type: app.project?.project_type,
      project_status: app.project?.status,
    }))

    return res.json({ applications })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// PUT /api/contractor/profile
// ─────────────────────────────────────
router.put('/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const {
      city, state, bio, specializations, experience_level,
      years_experience, available_for_work, full_name
    } = req.body

    const normalizedFullName =
      full_name === undefined || full_name === null ? undefined : String(full_name).trim()

    if (normalizedFullName !== undefined && normalizedFullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' })
    }

    if (normalizedFullName) {
      try {
        const { firstName, lastName } = splitFullName(normalizedFullName)
        const payload: { firstName: string; lastName?: string } = { firstName }
        if (lastName) payload.lastName = lastName
        await clerkClient.users.updateUser(req.clerkUserId!, payload)
      } catch (clerkErr: any) {
        console.warn('PUT /api/contractor/profile Clerk sync warning:', clerkErr?.message || clerkErr)
      }
    }

    // Calculate profile completion
    const updatedUser = {
      ...(city !== undefined && { city }),
      ...(state !== undefined && { state }),
      ...(bio !== undefined && { bio }),
      ...(specializations !== undefined && { specializations }),
      ...(experience_level !== undefined && { experience_level }),
      ...(years_experience !== undefined && { years_experience }),
      ...(available_for_work !== undefined && { available_for_work }),
      ...(normalizedFullName !== undefined && { full_name: normalizedFullName }),
      updated_at: new Date().toISOString(),
    }

    const { error } = await supabase
      .from('users')
      .update(updatedUser)
      .eq('id', dbUser.id)

    if (error) throw error

    // Re-fetch user to compute completion
    const { data: freshUser } = await supabase
      .from('users')
      .select('full_name, city, bio, gst_number, aadhaar_verified, specializations, profile_photo_url, bank_account_masked')
      .eq('id', dbUser.id)
      .single()

    const profileFields = [
      !!freshUser?.full_name, !!freshUser?.city, !!freshUser?.bio,
      !!freshUser?.gst_number, !!freshUser?.aadhaar_verified,
      (freshUser?.specializations?.length || 0) > 0,
      !!freshUser?.profile_photo_url,
    ]
    const profileCompletion = Math.round((profileFields.filter(Boolean).length / profileFields.length) * 100)

    await supabase
      .from('users')
      .update({ profile_completion: profileCompletion })
      .eq('id', dbUser.id)

    return res.json({ success: true, profile_completion: profileCompletion })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// GET /api/contractor/kyc/documents
// ─────────────────────────────────────
router.get('/kyc/documents', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data, error } = await supabase
      .from('kyc_documents')
      .select('id, document_type, file_url, status, rejection_reason, created_at')
      .eq('user_id', dbUser.id)
      .order('created_at', { ascending: false })

    if (error) throw error

    // Return only latest doc per type
    const seen = new Set<string>()
    const documents = (data || []).filter((doc: any) => {
      if (seen.has(doc.document_type)) return false
      seen.add(doc.document_type)
      return true
    })

    return res.json({ documents })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// PUT /api/contractor/kyc/gst
// ─────────────────────────────────────
router.put('/kyc/gst', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { gst_number } = req.body

    if (!gst_number) return res.status(400).json({ error: 'GST number required' })

    const normalizedGst = gst_number.toUpperCase().trim()

    // GSTIN format: 15 characters
    // 2 digits (state code) + 10 char PAN + 1 entity number + 1 'Z' + 1 checksum
    // Lenient check: just verify length and basic alphanumeric pattern
    if (normalizedGst.length !== 15 || !/^[0-9]{2}[A-Z0-9]{13}$/.test(normalizedGst)) {
      return res.status(400).json({ error: 'Invalid GST number. Must be 15 characters (e.g. 27AAPFU0939F1ZV)' })
    }

    const { error: updateError } = await supabase
      .from('users')
      .update({ gst_number: normalizedGst, updated_at: new Date().toISOString() })
      .eq('id', dbUser.id)

    if (updateError) throw updateError

    return res.json({ success: true, status: 'pending_verification' })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────
// POST /api/contractor/kyc/document
// ─────────────────────────────────────
router.post('/kyc/document', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { document_type, file_url, expiry_date } = req.body

    if (!document_type || !file_url) {
      return res.status(400).json({ error: 'document_type and file_url are required' })
    }

    const validTypes = ['aadhaar', 'pan', 'gst', 'bocw', 'insurance']
    if (!validTypes.includes(document_type)) {
      return res.status(400).json({ error: 'Invalid document_type' })
    }

    const { error } = await supabase.from('kyc_documents').insert({
      user_id: dbUser.id,
      document_type,
      file_url,
      expiry_date: expiry_date || null,
      status: 'pending',
      created_at: new Date().toISOString(),
    })

    if (error) throw error

    console.log(`[KYC] New ${document_type} document uploaded by user ${dbUser.id} — admin review required`)

    return res.json({ success: true })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
})

export default router
