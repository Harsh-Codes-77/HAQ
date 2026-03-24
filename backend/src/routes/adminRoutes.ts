import { Router } from 'express'
import { supabase } from '../services/supabase.js'
import { requireAdmin } from '../middleware/adminMiddleware.js'

const router = Router()

// All routes in this file require admin access
router.use(requireAdmin)

// ─────────────────────────────────────────────
// GET /api/admin/stats
// Platform-wide statistics for the admin overview
// ─────────────────────────────────────────────
router.get('/stats', async (req: any, res: any) => {
  try {
    // Count users by role
    const { count: totalBuilders } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'builder')

    const { count: totalContractors } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'contractor')

    const { count: bannedUsers } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', false)

    // Count projects by status
    const { count: totalProjects } = await supabase
      .from('projects')
      .select('*', { count: 'exact', head: true })

    const { count: activeProjects } = await supabase
      .from('projects')
      .select('*', { count: 'exact', head: true })
      .in('status', ['funded', 'in_progress'])

    // Count open disputes
    const { count: openDisputes } = await supabase
      .from('disputes')
      .select('*', { count: 'exact', head: true })
      .in('status', ['open', 'under_review'])

    // Total escrow amount from active projects
    const { data: escrowData } = await supabase
      .from('projects')
      .select('escrow_amount')
      .in('status', ['funded', 'in_progress'])

    const totalEscrow = escrowData?.reduce((sum, p) => sum + (parseFloat(p.escrow_amount) || 0), 0) || 0

    return res.status(200).json({
      totalBuilders: totalBuilders || 0,
      totalContractors: totalContractors || 0,
      bannedUsers: bannedUsers || 0,
      totalProjects: totalProjects || 0,
      activeProjects: activeProjects || 0,
      openDisputes: openDisputes || 0,
      totalEscrow,
    })
  } catch (err) {
    console.error('Error fetching admin stats:', err)
    return res.status(500).json({ error: 'Failed to fetch platform stats' })
  }
})

// ─────────────────────────────────────────────
// GET /api/admin/users
// List all users with optional filters
// Query params: role, status, search, page, limit
// ─────────────────────────────────────────────
router.get('/users', async (req: any, res: any) => {
  try {
    const { role, status, search, page = '1', limit = '20' } = req.query
    const offset = (parseInt(page) - 1) * parseInt(limit)

    let query = supabase
      .from('users')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1)

    if (role && role !== 'all') {
      query = query.eq('role', role)
    }

    if (status === 'active') {
      query = query.eq('is_active', true)
    } else if (status === 'banned') {
      query = query.eq('is_active', false)
    }

    if (search) {
      query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`)
    }

    // Exclude admin users from the list
    query = query.neq('role', 'admin')

    const { data, error, count } = await query

    if (error) {
      console.error('Error fetching users:', error)
      return res.status(500).json({ error: 'Failed to fetch users' })
    }

    return res.status(200).json({ users: data, total: count })
  } catch (err) {
    console.error('Error in /admin/users:', err)
    return res.status(500).json({ error: 'Failed to fetch users' })
  }
})

// ─────────────────────────────────────────────
// PUT /api/admin/users/:id/ban
// Ban a user — sets is_active = false
// ─────────────────────────────────────────────
router.put('/users/:id/ban', async (req: any, res: any) => {
  try {
    const { id } = req.params

    const { data, error } = await supabase
      .from('users')
      .update({ is_active: false })
      .eq('id', id)
      .neq('role', 'admin') // Prevent banning other admins
      .select()

    if (error) {
      console.error('Error banning user:', error)
      return res.status(500).json({ error: 'Failed to ban user' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'User not found or cannot be banned' })
    }

    return res.status(200).json({ success: true, user: data[0] })
  } catch (err) {
    console.error('Error in ban user:', err)
    return res.status(500).json({ error: 'Failed to ban user' })
  }
})

// ─────────────────────────────────────────────
// PUT /api/admin/users/:id/unban
// Unban a user — sets is_active = true
// ─────────────────────────────────────────────
router.put('/users/:id/unban', async (req: any, res: any) => {
  try {
    const { id } = req.params

    const { data, error } = await supabase
      .from('users')
      .update({ is_active: true })
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error unbanning user:', error)
      return res.status(500).json({ error: 'Failed to unban user' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'User not found' })
    }

    return res.status(200).json({ success: true, user: data[0] })
  } catch (err) {
    console.error('Error in unban user:', err)
    return res.status(500).json({ error: 'Failed to unban user' })
  }
})

// ─────────────────────────────────────────────
// GET /api/admin/projects
// List all projects with optional filters
// Query params: status, search, page, limit
// ─────────────────────────────────────────────
router.get('/projects', async (req: any, res: any) => {
  try {
    const { status, search, page = '1', limit = '20' } = req.query
    const offset = (parseInt(page) - 1) * parseInt(limit)

    let query = supabase
      .from('projects')
      .select(`
        *,
        builder:builder_id (id, full_name, email, role),
        contractor:contractor_id (id, full_name, email, role)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1)

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }

    if (search) {
      query = query.ilike('title', `%${search}%`)
    }

    const { data, error, count } = await query

    if (error) {
      console.error('Error fetching projects:', error)
      return res.status(500).json({ error: 'Failed to fetch projects' })
    }

    return res.status(200).json({ projects: data, total: count })
  } catch (err) {
    console.error('Error in /admin/projects:', err)
    return res.status(500).json({ error: 'Failed to fetch projects' })
  }
})

// ─────────────────────────────────────────────
// DELETE /api/admin/projects/:id
// Delete a project and cascade to its milestones
// ─────────────────────────────────────────────
router.delete('/projects/:id', async (req: any, res: any) => {
  try {
    const { id } = req.params

    // Delete milestones first (foreign key constraint)
    await supabase.from('milestones').delete().eq('project_id', id)

    // Delete disputes related to this project
    await supabase.from('disputes').delete().eq('project_id', id)

    // Delete transactions related to this project
    await supabase.from('transactions').delete().eq('project_id', id)

    // Delete reviews related to this project
    await supabase.from('reviews').delete().eq('project_id', id)

    // Delete the project itself
    const { data, error } = await supabase
      .from('projects')
      .delete()
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error deleting project:', error)
      return res.status(500).json({ error: 'Failed to delete project' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Project not found' })
    }

    return res.status(200).json({ success: true, message: 'Project deleted successfully' })
  } catch (err) {
    console.error('Error in delete project:', err)
    return res.status(500).json({ error: 'Failed to delete project' })
  }
})

// ─────────────────────────────────────────────
// GET /api/admin/disputes
// List all disputes with optional filters
// Query params: status, page, limit
// ─────────────────────────────────────────────
router.get('/disputes', async (req: any, res: any) => {
  try {
    const { status, page = '1', limit = '20' } = req.query
    const offset = (parseInt(page) - 1) * parseInt(limit)

    let query = supabase
      .from('disputes')
      .select(`
        *,
        project:project_id (id, title),
        raised_by_user:raised_by (id, full_name, email, role)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1)

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }

    const { data, error, count } = await query

    if (error) {
      console.error('Error fetching disputes:', error)
      return res.status(500).json({ error: 'Failed to fetch disputes' })
    }

    return res.status(200).json({ disputes: data, total: count })
  } catch (err) {
    console.error('Error in /admin/disputes:', err)
    return res.status(500).json({ error: 'Failed to fetch disputes' })
  }
})

// ─────────────────────────────────────────────
// PUT /api/admin/disputes/:id/resolve
// Resolve a dispute with admin notes
// Body: { resolution: 'resolved_builder' | 'resolved_contractor', notes: string }
// ─────────────────────────────────────────────
router.put('/disputes/:id/resolve', async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { resolution, notes } = req.body

    if (!resolution || !['resolved_builder', 'resolved_contractor'].includes(resolution)) {
      return res.status(400).json({ error: 'Invalid resolution. Must be resolved_builder or resolved_contractor' })
    }

    const { data, error } = await supabase
      .from('disputes')
      .update({
        status: resolution,
        resolution_notes: notes || '',
        resolved_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error resolving dispute:', error)
      return res.status(500).json({ error: 'Failed to resolve dispute' })
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Dispute not found' })
    }

    return res.status(200).json({ success: true, dispute: data[0] })
  } catch (err) {
    console.error('Error in resolve dispute:', err)
    return res.status(500).json({ error: 'Failed to resolve dispute' })
  }
})

export default router
