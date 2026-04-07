'use client'

// Contractor notifications page — reuses the same notifications components
// but pre-filters and links go to /contractor/* paths

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Bell, Settings as SettingsIcon, ArrowRight, X } from 'lucide-react'
import { gsap } from '@/lib/gsap'
import { useNotifications, type NotificationItem, type NotificationTypeFilter } from '@/hooks/useNotifications'
import { useNotificationCounts } from '@/hooks/useNotificationCounts'
import { useDashboardStore } from '@/lib/dashboardStore'

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

const FILTER_TABS: Array<{ value: NotificationTypeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'payment', label: 'Payments ' },
  { value: 'milestone', label: 'Milestones ' },
  { value: 'system', label: 'Updates ' },
]

const iconForType = (type: NotificationItem['type']) => {
  switch (type) {
    case 'payment': return { emoji: '', bg: 'rgba(34,197,94,0.15)' }
    case 'milestone': return { emoji: '', bg: 'color-mix(in oklab, var(--primary), transparent 85%)' }
    case 'review': return { emoji: '', bg: 'rgba(139,92,246,0.15)' }
    default: return { emoji: '', bg: 'rgba(107,114,128,0.15)' }
  }
}

const formatTimeAgo = (iso: string) => {
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)))
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(new Date(iso))
}

const getDateGroup = (iso: string) => {
  const now = new Date()
  const date = new Date(iso)
  const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0)
  const yesterdayStart = new Date(todayStart); yesterdayStart.setDate(yesterdayStart.getDate() - 1)
  const weekStart = new Date(todayStart); weekStart.setDate(weekStart.getDate() - 7)
  if (date >= todayStart) return 'TODAY'
  if (date >= yesterdayStart) return 'YESTERDAY'
  if (date >= weekStart) return 'THIS WEEK'
  return 'EARLIER'
}

export default function ContractorNotificationsPage() {
  const router = useRouter()
  const { user } = useUser()

  const [filter, setFilter] = useState<NotificationTypeFilter>('all')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<NotificationItem[]>([])

  const { notifications, total, unreadCount, totalPages, loading, error, refetch } = useNotifications(filter, page, 20)
  const { totalUnread, byType, refetch: refetchCounts } = useNotificationCounts()
  const { setUnreadNotifications } = useDashboardStore()

  useEffect(() => { setUnreadNotifications(totalUnread) }, [setUnreadNotifications, totalUnread])
  useEffect(() => { setPage(1); setItems([]) }, [filter])

  useEffect(() => {
    if (!notifications.length && page > 1) return
    setItems((prev) => {
      if (page === 1) return notifications
      const known = new Set(prev.map((n) => n.id))
      const merged = [...prev]
      for (const n of notifications) { if (!known.has(n.id)) merged.push(n) }
      return merged
    })
  }, [notifications, page])

  useEffect(() => {
    if (!items.length) return
    gsap.from('.notification-item', { x: -16, opacity: 0, stagger: 0.05, duration: 0.35, ease: 'power2.out' })
  }, [items])

  const grouped = useMemo(() => {
    const groups: Record<string, NotificationItem[]> = { TODAY: [], YESTERDAY: [], 'THIS WEEK': [], EARLIER: [] }
    for (const item of items) groups[getDateGroup(item.created_at)].push(item)
    return groups
  }, [items])

  const markOneRead = async (id: string) => {
    if (!user?.id) return
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)))
    try {
      await axios.put(`${API_BASE}/notifications/${id}/read`, {}, { headers: authHeaders(user.id) })
      refetchCounts()
    } catch { refetch(); refetchCounts() }
  }

  const onOpenNotification = async (notification: NotificationItem) => {
    if (!notification.is_read) await markOneRead(notification.id)
    if (notification.action_url) router.push(notification.action_url)
  }

  const dismissNotification = async (id: string) => {
    if (!user?.id) return
    const prev = items
    setItems((p) => p.filter((n) => n.id !== id))
    try {
      await axios.delete(`${API_BASE}/notifications/${id}`, { headers: authHeaders(user.id) })
      refetchCounts()
    } catch { setItems(prev); toast.error('Failed to dismiss') }
  }

  const markAllRead = async () => {
    if (!user?.id) return
    setItems((p) => p.map((n) => ({ ...n, is_read: true })))
    try {
      await axios.put(`${API_BASE}/notifications/read-all`, {}, { headers: authHeaders(user.id) })
      refetch(); refetchCounts()
    } catch { toast.error('Failed to mark all as read'); refetch(); refetchCounts() }
  }

  const noData = !loading && items.length === 0

  return (
    <div className="page-content space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="font-syne text-2xl font-bold text-text">Notifications</h2>
          {totalUnread > 0 && (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">{totalUnread} unread</span>
          )}
        </div>
        {totalUnread > 0 && (
          <button onClick={markAllRead} className="rounded-xl border border-border/70 px-3 py-2 text-sm text-muted hover:text-text">
            Mark All Read
          </button>
        )}
      </div>

      {/* Filter tabs */}
      <div className="border-b border-border/70">
        <div className="flex gap-0">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                filter === tab.value ? 'text-text border-primary' : 'text-muted border-transparent hover:text-text/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading && page === 1 ? (
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-border/70 bg-card" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red/30 bg-red/10 p-4 text-sm text-red"> {error}</div>
      ) : noData ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center">
          <Bell className="mx-auto h-12 w-12 text-muted" />
          <p className="mt-3 font-syne text-xl font-bold text-text">You&apos;re all caught up!</p>
          <p className="mt-1 text-sm text-muted">
            {filter === 'all' ? 'No notifications yet.' : 'Try another filter.'}
          </p>
          {filter !== 'all' && (
            <button onClick={() => setFilter('all')} className="mt-3 text-sm font-semibold text-primary">View All</button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {(['TODAY', 'YESTERDAY', 'THIS WEEK', 'EARLIER'] as const).map((group) => {
            const groupItems = grouped[group]
            if (!groupItems?.length) return null
            return (
              <section key={group}>
                <p className="mb-2 px-1 text-[11px] uppercase tracking-[0.14em] text-muted">{group}</p>
                <div className="space-y-2">
                  {groupItems.map((notification) => {
                    const icon = iconForType(notification.type)
                    const unread = !notification.is_read
                    return (
                      <article
                        key={notification.id}
                        onClick={() => onOpenNotification(notification)}
                        className={`notification-item group flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                          unread ? 'border-primary/20 bg-card' : 'border-border bg-surface'
                        }`}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base" style={{ background: icon.bg }}>
                          {icon.emoji}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-sm ${unread ? 'font-bold text-text' : 'font-medium text-text/85'}`}>
                            {notification.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-sm text-muted">{notification.message}</p>
                          <p className="mt-1 text-[11px] text-muted">{formatTimeAgo(notification.created_at)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {unread && <span className="notification-dot h-2 w-2 rounded-full bg-blue-400" />}
                          {notification.action_url && (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-border/70 text-muted">
                              <ArrowRight className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); dismissNotification(notification.id) }}
                            className="opacity-0 transition-opacity group-hover:opacity-100 rounded p-1 text-muted hover:bg-card hover:text-text"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )
          })}

          {page < totalPages && (
            <div className="pt-2 text-center">
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loading}
                className="rounded-xl border border-border/70 px-4 py-2 text-sm text-muted hover:text-text disabled:opacity-60"
              >
                {loading ? 'Loading...' : 'Load More'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
