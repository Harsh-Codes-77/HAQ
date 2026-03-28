import { Router, type NextFunction, type Request, type Response } from 'express'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

type AuthedRequest = Request & { clerkUserId?: string }

const router = Router()

const getAuth = (req: Request) => ({
  userId: req.headers.authorization?.split(' ')[1] || null,
})

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
}

const toNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

router.get('/contractors', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const {
      search = '',
      city = 'all',
      specialization = 'all',
      min_rating = 'any',
      gst_only = 'false',
      insurance_only = 'false',
      sort = 'rating',
      page = '1',
      limit = '12',
    } = req.query as Record<string, string>

    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12))
    const offset = (pageNum - 1) * limitNum

    let query = supabase
      .from('users')
      .select(
        `
        id,
        full_name,
        city,
        state,
        profile_photo_url,
        rating,
        specializations,
        bio,
        gst_number,
        aadhaar_verified,
        insurance_verified,
        bocw_verified,
        available_for_work,
        created_at,
        reviews:reviews!reviewee_id(
          rating,
          comment,
          created_at,
          reviewer:users!reviewer_id(full_name)
        ),
        projects_as_contractor:projects!contractor_id(id, status)
      `,
        { count: 'exact' },
      )
      .eq('role', 'contractor')
      .eq('is_active', true)
      .eq('aadhaar_verified', true)

    if (search && search.trim()) {
      const q = search.trim()
      query = query.or(`full_name.ilike.%${q}%,city.ilike.%${q}%,state.ilike.%${q}%`)
    }

    if (city && city !== 'all') {
      query = query.ilike('city', `%${city}%`)
    }

    if (specialization && specialization !== 'all') {
      query = query.contains('specializations', [specialization])
    }

    if (gst_only === 'true') {
      query = query.not('gst_number', 'is', null)
    }

    if (insurance_only === 'true') {
      query = query.eq('insurance_verified', true)
    }

    if (min_rating && min_rating !== 'any') {
      const minRatingMap: Record<string, number> = {
        '3': 3,
        '4': 4,
        '4.5': 4.5,
      }
      const ratingValue = minRatingMap[min_rating]
      if (ratingValue) query = query.gte('rating', ratingValue)
    }

    switch (sort) {
      case 'newest':
        query = query.order('created_at', { ascending: false })
        break
      default:
        query = query.order('rating', { ascending: false, nullsFirst: false })
    }

    query = query.range(offset, offset + limitNum - 1)

    const [{ data: contractors, count, error }, { data: cityRows }] = await Promise.all([
      query,
      supabase
        .from('users')
        .select('city')
        .eq('role', 'contractor')
        .eq('is_active', true)
        .eq('aadhaar_verified', true)
        .not('city', 'is', null),
    ])

    if (error) throw error

    const transformed = (contractors || []).map((contractor: any) => {
      const allReviews = Array.isArray(contractor.reviews) ? contractor.reviews : []
      const contractorProjects = Array.isArray(contractor.projects_as_contractor)
        ? contractor.projects_as_contractor
        : []

      const completedProjects = contractorProjects.filter((project: any) => project.status === 'completed').length
      const activeProjects = contractorProjects.filter((project: any) => project.status === 'in_progress').length

      const sortedReviews = [...allReviews].sort((a, b) => {
        const aTime = new Date(a.created_at || 0).getTime()
        const bTime = new Date(b.created_at || 0).getTime()
        return bTime - aTime
      })
      const latestReview = sortedReviews[0] || null
      const reviewerName = latestReview?.reviewer?.full_name || ''

      return {
        id: contractor.id,
        full_name: contractor.full_name,
        city: contractor.city,
        state: contractor.state,
        profile_photo_url: contractor.profile_photo_url,
        rating: toNumber(contractor.rating, 0),
        review_count: allReviews.length,
        specializations: contractor.specializations || [],
        bio: contractor.bio,
        gst_verified: Boolean(contractor.gst_number),
        aadhaar_verified: Boolean(contractor.aadhaar_verified),
        insurance_verified: Boolean(contractor.insurance_verified),
        bocw_verified: Boolean(contractor.bocw_verified),
        available_for_work: contractor.available_for_work !== false,
        total_projects: completedProjects,
        active_projects: activeProjects,
        on_time_rate: 85,
        total_value_handled: 0,
        latest_review: latestReview
          ? {
              comment: latestReview.comment,
              created_at: latestReview.created_at,
              reviewer_first_name: String(reviewerName || '').split(' ')[0] || 'Builder',
            }
          : null,
        created_at: contractor.created_at,
      }
    })

    const sorted = sort === 'projects'
      ? [...transformed].sort((a, b) => b.total_projects - a.total_projects)
      : transformed

    const uniqueCities = Array.from(
      new Set((cityRows || []).map((row: any) => String(row.city || '').trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b))

    return res.json({
      contractors: sorted,
      total: count || 0,
      page: pageNum,
      total_pages: Math.ceil((count || 0) / limitNum),
      cities: uniqueCities,
    })
  } catch (err: any) {
    console.error('GET /api/contractors error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch contractors' })
  }
})

router.get('/contractors/:id/reviews', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { id } = req.params
    const { page = '1', limit = '5' } = req.query as Record<string, string>

    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const limitNum = Math.min(30, Math.max(1, parseInt(limit, 10) || 5))
    const offset = (pageNum - 1) * limitNum

    const { data: reviews, count, error } = await supabase
      .from('reviews')
      .select(
        `
        id,
        rating,
        comment,
        created_at,
        reviewer:users!reviewer_id(full_name, city),
        project:projects!project_id(project_type, city)
      `,
        { count: 'exact' },
      )
      .eq('reviewee_id', id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limitNum - 1)

    if (error) throw error

    const sanitized = (reviews || []).map((review: any) => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      created_at: review.created_at,
      reviewer_initial: review.reviewer?.full_name?.charAt(0) || 'B',
      reviewer_city: review.reviewer?.city || '',
      project_type: review.project?.project_type || '',
    }))

    const { data: allRatings, error: breakdownError } = await supabase
      .from('reviews')
      .select('rating')
      .eq('reviewee_id', id)

    if (breakdownError) throw breakdownError

    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
    ;(allRatings || []).forEach((entry: any) => {
      const key = Number(entry.rating) as keyof typeof breakdown
      if (breakdown[key] !== undefined) breakdown[key] += 1
    })

    return res.json({
      reviews: sanitized,
      total: count || 0,
      page: pageNum,
      total_pages: Math.ceil((count || 0) / limitNum),
      breakdown,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load reviews' })
  }
})

router.get('/contractors/:id/work-history', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { id } = req.params

    const { data: projects, error } = await supabase
      .from('projects')
      .select(
        `
        id,
        project_type,
        city,
        state,
        total_amount,
        status,
        end_date,
        milestones(id, status)
      `,
      )
      .eq('contractor_id', id)
      .in('status', ['completed', 'in_progress'])
      .order('end_date', { ascending: false, nullsFirst: false })

    if (error) throw error

    const projectIds = (projects || []).map((project: any) => project.id)
    const { data: reviewRows } = projectIds.length
      ? await supabase
          .from('reviews')
          .select('project_id, rating')
          .eq('reviewee_id', id)
          .in('project_id', projectIds)
      : { data: [] }

    const ratingByProject = new Map<string, number>()
    ;(reviewRows || []).forEach((row: any) => {
      if (!ratingByProject.has(row.project_id)) {
        ratingByProject.set(row.project_id, toNumber(row.rating, 0))
      }
    })

    const history = (projects || []).map((project: any) => {
      const milestones = Array.isArray(project.milestones) ? project.milestones : []
      return {
        project_type: project.project_type,
        city: project.city,
        state: project.state,
        approx_value: toNumber(project.total_amount, 0),
        status: project.status,
        completed_date: project.end_date,
        total_milestones: milestones.length,
        completed_milestones: milestones.filter((m: any) => m.status === 'paid').length,
        rating_received: ratingByProject.get(project.id) || null,
      }
    })

    return res.json({ history })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load work history' })
  }
})

router.get('/contractors/:id/certifications', requireAuth, async (_req: AuthedRequest, res: Response) => {
  return res.json({ certifications: [] })
})

router.post('/contractors/:id/invite', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { userId: clerkUserId } = getAuth(req)
    const dbUser = await syncAndGetUser(clerkUserId!)
    const { id: contractorId } = req.params
    const { project_id, message } = req.body as { project_id?: string; message?: string }

    if (!project_id) {
      return res.status(400).json({ error: 'project_id is required' })
    }

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, title, status')
      .eq('id', project_id)
      .eq('builder_id', dbUser.id)
      .single()

    if (projectError || !project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const { data: contractor, error: contractorError } = await supabase
      .from('users')
      .select('id, full_name')
      .eq('id', contractorId)
      .eq('role', 'contractor')
      .eq('is_active', true)
      .single()

    if (contractorError || !contractor) {
      return res.status(404).json({ error: 'Contractor not found' })
    }

    const { data: existing } = await supabase
      .from('contractor_invitations')
      .select('id, status')
      .eq('project_id', project_id)
      .eq('contractor_id', contractorId)
      .eq('builder_id', dbUser.id)
      .maybeSingle()

    if (existing && existing.status === 'pending') {
      return res.status(400).json({
        error: 'You already sent an invitation to this contractor for this project',
      })
    }

    const { error: inviteError } = await supabase
      .from('contractor_invitations')
      .upsert(
        {
          project_id,
          contractor_id: contractorId,
          builder_id: dbUser.id,
          message: message || null,
          status: 'pending',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'project_id,contractor_id,builder_id' },
      )

    if (inviteError) throw inviteError

    const notifyMessage = message
      ? `You have been invited to work on "${project.title}". Message: "${message}"`
      : `You have been invited to work on "${project.title}".`

    await supabase.from('notifications').insert({
      user_id: contractorId,
      title: 'New Project Invitation! 🎉',
      message: notifyMessage,
      type: 'system',
      action_url: '/contractor/projects/invitations',
      is_read: false,
    })

    return res.json({ success: true, message: 'Invitation sent successfully' })
  } catch (err: any) {
    console.error('POST /api/contractors/:id/invite error:', err)
    return res.status(500).json({ error: err.message || 'Failed to send invitation' })
  }
})

router.get('/contractors/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { id } = req.params

    const { data: contractor, error } = await supabase
      .from('users')
      .select(
        `
        id,
        full_name,
        city,
        state,
        profile_photo_url,
        rating,
        specializations,
        bio,
        gst_number,
        aadhaar_verified,
        insurance_verified,
        bocw_verified,
        available_for_work,
        response_rate,
        created_at,
        company_name
      `,
      )
      .eq('id', id)
      .eq('role', 'contractor')
      .eq('is_active', true)
      .single()

    if (error || !contractor) {
      return res.status(404).json({ error: 'Contractor not found' })
    }

    const [{ data: reviews }, { count: projectCount }, { count: activeProjectCount }] = await Promise.all([
      supabase
        .from('reviews')
        .select('rating, comment, created_at')
        .eq('reviewee_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('contractor_id', id)
        .eq('status', 'completed'),
      supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('contractor_id', id)
        .eq('status', 'in_progress'),
    ])

    const reviewCount = reviews?.length || 0
    const avgRating = reviewCount > 0
      ? reviews!.reduce((sum: number, review: any) => sum + toNumber(review.rating, 0), 0) / reviewCount
      : 0

    return res.json({
      ...contractor,
      gst_masked: contractor.gst_number
        ? contractor.gst_number.slice(0, 2) + '****' + contractor.gst_number.slice(-3)
        : null,
      gst_verified: Boolean(contractor.gst_number),
      review_count: reviewCount,
      avg_rating: Number(avgRating.toFixed(1)),
      total_projects: projectCount || 0,
      active_projects: activeProjectCount || 0,
      on_time_rate: 85,
      total_value_handled: 0,
      repeat_rate: 65,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load contractor profile' })
  }
})

export default router
