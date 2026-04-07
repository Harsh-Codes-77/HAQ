'use client'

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
  { value: 'dispute', label: 'Disputes ' },
  { value: 'system', label: 'System ' },
]

type PreferencesState = Record<string, { in_app: boolean; whatsapp: boolean; email: boolean }>

const DEFAULT_PREFERENCES: PreferencesState = {
  milestone_submitted: { in_app: true, whatsapp: true, email: true },
  payment_released: { in_app: true, whatsapp: true, email: true },
  dispute_updates: { in_app: true, whatsapp: true, email: true },
  contractor_response: { in_app: true, whatsapp: true, email: false },
  contractor_match: { in_app: true, whatsapp: false, email: true },
  project_status: { in_app: true, whatsapp: false, email: false },
  system_announcements: { in_app: true, whatsapp: false, email: false },
}

const PREFERENCE_ROWS: Array<{ key: keyof typeof DEFAULT_PREFERENCES; label: string }> = [
  { key: 'milestone_submitted', label: 'Milestone submitted' },
  { key: 'payment_released', label: 'Payment released' },
  { key: 'dispute_updates', label: 'Dispute updates' },
  { key: 'contractor_response', label: 'Contractor response' },
  { key: 'contractor_match', label: 'New contractor match' },
  { key: 'project_status', label: 'Project status changes' },
  { key: 'system_announcements', label: 'System announcements' },
]

const iconForType = (type: NotificationItem['type']) => {
  switch (type) {
    case 'payment':
      return { emoji: '', bg: 'rgba(34,197,94,0.15)' }
    case 'milestone':
      return { emoji: '', bg: 'color-mix(in oklab, var(--primary), transparent 85%)' }
    case 'dispute':
      return { emoji: '', bg: 'rgba(239,68,68,0.15)' }
    case 'review':
      return { emoji: '', bg: 'rgba(139,92,246,0.15)' }
    default:
      return { emoji: '', bg: 'rgba(107,114,128,0.15)' }
  }
}

const formatTimeAgo = (iso: string) => {
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)))
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(new Date(iso))
}

const getDateGroup = (iso: string) => {
  const now = new Date()
  const date = new Date(iso)

  const todayStart = new Date(now)
  todayStart.setHours(0, 0, 0, 0)

  const yesterdayStart = new Date(todayStart)
  yesterdayStart.setDate(yesterdayStart.getDate() - 1)

  const weekStart = new Date(todayStart)
  weekStart.setDate(weekStart.getDate() - 7)

  if (date >= todayStart) return 'TODAY'
  if (date >= yesterdayStart) return 'YESTERDAY'
  if (date >= weekStart) return 'THIS WEEK'
  return 'EARLIER'
}

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={disabled}
      className={`relative h-5 w-10 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-[#2A2A2A]'} ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full transition-transform ${checked ? 'translate-x-5 bg-white' : 'translate-x-0.5 bg-gray-400'}`}
      />
    </button>
  )
}

function NotificationSettingsModal({
  isOpen,
  initialPreferences,
  email,
  onClose,
  onSave,
}: {
  isOpen: boolean
  initialPreferences: PreferencesState
  email: string
  onClose: () => void
  onSave: (preferences: PreferencesState) => Promise<void>
}) {
  const [preferences, setPreferences] = useState<PreferencesState>(initialPreferences)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isOpen) setPreferences(initialPreferences)
  }, [initialPreferences, isOpen])

  if (!isOpen) return null

  const toggleChannel = (row: keyof typeof DEFAULT_PREFERENCES, channel: 'whatsapp' | 'email') => {
    setPreferences((prev) => ({
      ...prev,
      [row]: {
        ...prev[row],
        [channel]: !prev[row][channel],
      },
    }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-[480px] rounded-2xl border border-border/70 bg-card p-5">
        <h3 className="font-syne text-xl font-bold text-text">Notification Preferences</h3>
        <p className="mt-1 text-sm text-muted">Choose how you want to be notified.</p>

        <div className="mt-4 overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full min-w-[420px] text-sm">
            <thead className="bg-surface text-muted">
              <tr>
                <th className="px-3 py-2 text-left">Event Type</th>
                <th className="px-3 py-2 text-center">In-App</th>
                <th className="px-3 py-2 text-center">WhatsApp</th>
                <th className="px-3 py-2 text-center">Email</th>
              </tr>
            </thead>
            <tbody>
              {PREFERENCE_ROWS.map((row) => (
                <tr key={row.key} className="border-t border-border/70">
                  <td className="px-3 py-2 text-text">{row.label}</td>
                  <td className="px-3 py-2 text-center">
                    <span title="Cannot disable in-app notifications" className="inline-flex items-center gap-1 text-xs text-muted"> </span>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <Toggle
                      checked={preferences[row.key].whatsapp}
                      onChange={() => toggleChannel(row.key, 'whatsapp')}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <Toggle
                      checked={preferences[row.key].email}
                      onChange={() => toggleChannel(row.key, 'email')}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-xs text-muted leading-relaxed">
          WhatsApp notifications require your verified phone number. Email notifications go to {email || 'your registered email'}.
        </p>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border/70 px-4 py-2 text-sm text-muted hover:text-text"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true)
              try {
                await onSave(preferences)
              } finally {
                setSaving(false)
              }
            }}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-[#0B0F14] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function BuilderNotificationsPage() {
  const router = useRouter()
  const { user } = useUser()

  const [filter, setFilter] = useState<NotificationTypeFilter>('all')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<NotificationItem[]>([])
  const [showPreferences, setShowPreferences] = useState(false)
  const [preferences, setPreferences] = useState<PreferencesState>(DEFAULT_PREFERENCES)

  const { notifications, total, unreadCount, totalPages, loading, error, refetch } = useNotifications(filter, page, 20)
  const { totalUnread, byType, refetch: refetchCounts } = useNotificationCounts()
  const { setUnreadNotifications } = useDashboardStore()

  useEffect(() => {
    setUnreadNotifications(totalUnread)
  }, [setUnreadNotifications, totalUnread])

  useEffect(() => {
    setPage(1)
    setItems([])
  }, [filter])

  useEffect(() => {
    if (!notifications.length && page > 1) return

    setItems((prev) => {
      if (page === 1) return notifications
      const known = new Set(prev.map((item) => item.id))
      const merged = [...prev]
      for (const nextItem of notifications) {
        if (!known.has(nextItem.id)) merged.push(nextItem)
      }
      return merged
    })
  }, [notifications, page])

  useEffect(() => {
    if (!items.length) return
    gsap.from('.notification-item', { x: -16, opacity: 0, stagger: 0.05, duration: 0.35, ease: 'power2.out' })
  }, [items])

  const grouped = useMemo(() => {
    const groups: Record<string, NotificationItem[]> = {
      TODAY: [],
      YESTERDAY: [],
      'THIS WEEK': [],
      EARLIER: [],
    }

    for (const item of items) {
      groups[getDateGroup(item.created_at)].push(item)
    }

    return groups
  }, [items])

  const markOneRead = async (notificationId: string) => {
    if (!user?.id) return

    setItems((prev) => prev.map((item) => (item.id === notificationId ? { ...item, is_read: true } : item)))

    try {
      await axios.put(`${API_BASE}/notifications/${notificationId}/read`, {}, { headers: authHeaders(user.id) })
      refetchCounts()
    } catch {
      refetch()
      refetchCounts()
    }
  }

  const onOpenNotification = async (notification: NotificationItem) => {
    if (!notification.is_read) await markOneRead(notification.id)
    if (notification.action_url) router.push(notification.action_url)
  }

  const dismissNotification = async (notificationId: string) => {
    if (!user?.id) return

    const previous = items
    setItems((prev) => prev.filter((item) => item.id !== notificationId))

    try {
      await axios.delete(`${API_BASE}/notifications/${notificationId}`, { headers: authHeaders(user.id) })
      refetchCounts()
    } catch {
      setItems(previous)
      toast.error('Failed to dismiss notification')
    }
  }

  const markAllRead = async () => {
    if (!user?.id) return

    setItems((prev) => prev.map((item) => ({ ...item, is_read: true })))
    gsap.to('.notification-dot', { opacity: 0, duration: 0.2, stagger: 0.01 })

    try {
      await axios.put(`${API_BASE}/notifications/read-all`, {}, { headers: authHeaders(user.id) })
      refetch()
      refetchCounts()
    } catch {
      toast.error('Failed to mark all as read')
      refetch()
      refetchCounts()
    }
  }

  const noData = !loading && items.length === 0

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-syne text-2xl font-bold text-text">Notifications</h2>
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">{totalUnread} unread</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {totalUnread > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="rounded-xl border border-border/70 px-3 py-2 text-sm text-muted hover:text-text"
            >
              Mark All Read
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPreferences(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/70 bg-surface text-muted hover:text-text"
            title="Notification settings"
          >
            <SettingsIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTER_TABS.map((tab) => {
          const isActive = filter === tab.value
          const unreadByTab =
            tab.value === 'all'
              ? totalUnread
              : tab.value === 'payment'
                ? byType.payment
                : tab.value === 'milestone'
                  ? byType.milestone
                  : tab.value === 'dispute'
                    ? byType.dispute
                    : byType.system

          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
                isActive
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-card text-muted hover:text-text'
              }`}
            >
              {tab.label}
              {unreadByTab > 0 && <span className="ml-1 rounded bg-black/20 px-1.5 py-0.5 text-[10px]">{unreadByTab}</span>}
            </button>
          )
        })}
      </div>

      {loading && page === 1 ? (
        <div className="space-y-2">
          {[...Array(6)].map((_, idx) => (
            <div key={idx} className="h-20 animate-pulse rounded-xl border border-border/70 bg-card" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red/30 bg-red/10 p-4 text-sm text-red"> {error}</div>
      ) : noData ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center">
          <Bell className="mx-auto h-12 w-12 text-muted" />
          <p className="mt-3 font-syne text-xl font-bold text-text">{filter === 'all' ? "You're all caught up!" : `No ${filter} notifications.`}</p>
          <p className="mt-1 text-sm text-muted">{filter === 'all' ? 'No notifications yet.' : 'Try another filter to view more updates.'}</p>
          {filter !== 'all' && (
            <button type="button" onClick={() => setFilter('all')} className="mt-3 text-sm font-semibold text-primary">View All</button>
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
                          unread
                            ? 'border-primary/20 bg-card'
                            : 'border-border bg-surface'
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
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              dismissNotification(notification.id)
                            }}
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
                type="button"
                onClick={() => setPage((prev) => prev + 1)}
                disabled={loading}
                className="rounded-xl border border-border/70 px-4 py-2 text-sm text-muted hover:text-text disabled:opacity-60"
              >
                {loading ? 'Loading...' : 'Load More Notifications'}
              </button>
            </div>
          )}
        </div>
      )}

      <NotificationSettingsModal
        isOpen={showPreferences}
        initialPreferences={preferences}
        email={user?.primaryEmailAddress?.emailAddress || ''}
        onClose={() => setShowPreferences(false)}
        onSave={async (nextPreferences) => {
          if (!user?.id) return
          await axios.put(
            `${API_BASE}/notifications/preferences`,
            { preferences: nextPreferences },
            { headers: authHeaders(user.id) },
          )
          setPreferences(nextPreferences)
          toast.success('Notification preferences saved ')
          setShowPreferences(false)
        }}
      />
    </div>
  )
}
