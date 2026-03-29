import { Router, type NextFunction, type Request, type Response } from 'express'
import { z } from 'zod'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

const router = Router()

type AuthedRequest = Request & { clerkUserId?: string }

type NotificationType = 'payment' | 'milestone' | 'dispute' | 'system' | 'review'

const ALLOWED_NOTIFICATION_TYPES: NotificationType[] = ['payment', 'milestone', 'dispute', 'system', 'review']

const preferencesSchema = z.object({
  preferences: z.record(z.string(), z.any()),
})

const getAuth = (req: Request) => ({ userId: req.headers.authorization?.split(' ')[1] || null })

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
}

const parsePositiveInt = (raw: string | undefined, fallback: number, max = 100) => {
  const value = Number.parseInt(raw || '', 10)
  if (!Number.isFinite(value) || value < 1) return fallback
  return Math.min(value, max)
}

router.get('/', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const typeFilter = String(req.query.type || 'all').toLowerCase()
    const page = parsePositiveInt(String(req.query.page || '1'), 1)
    const limit = parsePositiveInt(String(req.query.limit || '20'), 20, 50)

    if (typeFilter !== 'all' && !ALLOWED_NOTIFICATION_TYPES.includes(typeFilter as NotificationType)) {
      return res.status(400).json({ error: 'Invalid notification type filter' })
    }

    const from = (page - 1) * limit
    const to = from + limit - 1

    let notificationsQuery = supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', dbUser.id)
      .is('deleted_at', null)

    if (typeFilter !== 'all') notificationsQuery = notificationsQuery.eq('type', typeFilter)

    notificationsQuery = notificationsQuery.order('created_at', { ascending: false }).range(from, to)

    const [notificationsResult, unreadResult] = await Promise.all([
      notificationsQuery,
      supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', dbUser.id)
        .eq('is_read', false)
        .is('deleted_at', null),
    ])

    if (notificationsResult.error) throw notificationsResult.error
    if (unreadResult.error) throw unreadResult.error

    const notifications = notificationsResult.data || []
    const total = notificationsResult.count || 0
    const unreadCount = unreadResult.count || 0

    return res.json({
      notifications,
      total,
      unread_count: unreadCount,
      page,
      total_pages: Math.ceil(total / limit),
    })
  } catch (err: any) {
    console.error('GET /api/notifications error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch notifications' })
  }
})

router.put('/read-all', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', dbUser.id)
      .eq('is_read', false)
      .is('deleted_at', null)
      .select('id')

    if (error) throw error

    return res.json({ success: true, updated_count: (data || []).length })
  } catch (err: any) {
    console.error('PUT /api/notifications/read-all error:', err)
    return res.status(500).json({ error: err.message || 'Failed to mark notifications as read' })
  }
})

router.put('/:id/read', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const id = String(req.params.id)

    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', dbUser.id)
      .is('deleted_at', null)
      .select('*')
      .maybeSingle()

    if (error) throw error
    if (!data) return res.status(404).json({ error: 'Notification not found' })

    return res.json({ success: true, notification: data })
  } catch (err: any) {
    console.error('PUT /api/notifications/:id/read error:', err)
    return res.status(500).json({ error: err.message || 'Failed to mark notification as read' })
  }
})

router.delete('/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const id = String(req.params.id)

    const { data, error } = await supabase
      .from('notifications')
      .update({ deleted_at: new Date().toISOString(), is_read: true })
      .eq('id', id)
      .eq('user_id', dbUser.id)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) return res.status(404).json({ error: 'Notification not found' })

    return res.json({ success: true })
  } catch (err: any) {
    console.error('DELETE /api/notifications/:id error:', err)
    return res.status(500).json({ error: err.message || 'Failed to delete notification' })
  }
})

router.get('/counts', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: notifications, error } = await supabase
      .from('notifications')
      .select('type, is_read')
      .eq('user_id', dbUser.id)
      .is('deleted_at', null)

    if (error) throw error

    const all = notifications || []
    const unread = all.filter((item: any) => !item.is_read)

    return res.json({
      total_unread: unread.length,
      by_type: {
        payment: unread.filter((n: any) => n.type === 'payment').length,
        milestone: unread.filter((n: any) => n.type === 'milestone').length,
        dispute: unread.filter((n: any) => n.type === 'dispute').length,
        system: unread.filter((n: any) => n.type === 'system').length,
      },
    })
  } catch (err: any) {
    console.error('GET /api/notifications/counts error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch notification counts' })
  }
})

router.put('/preferences', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = preferencesSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors })
    }

    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { error } = await supabase
      .from('notification_preferences')
      .upsert(
        {
          user_id: dbUser.id,
          preferences: parsed.data.preferences,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      )

    if (error) throw error

    return res.json({ success: true })
  } catch (err: any) {
    console.error('PUT /api/notifications/preferences error:', err)
    return res.status(500).json({ error: err.message || 'Failed to update notification preferences' })
  }
})

export default router
