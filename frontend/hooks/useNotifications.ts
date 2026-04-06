'use client'

import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export type NotificationTypeFilter = 'all' | 'payment' | 'milestone' | 'dispute' | 'system'

export type NotificationItem = {
  id: string
  user_id: string
  title: string
  message: string
  type: 'payment' | 'milestone' | 'dispute' | 'system' | 'review'
  is_read: boolean
  action_url: string | null
  created_at: string
}

type NotificationsApiResponse = {
  notifications: NotificationItem[]
  total: number
  unread_count: number
  page: number
  total_pages: number
}

export function useNotifications(type: NotificationTypeFilter, page = 1, limit = 20) {
  const { user, isLoaded } = useUser()
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [total, setTotal] = useState(0)
  const [unreadCount, setUnreadCount] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) return

    setLoading(true)

    const params = new URLSearchParams({
      type,
      page: String(page),
      limit: String(limit),
    })

    axios
      .get<NotificationsApiResponse>(`${API_BASE}/notifications?${params.toString()}`, {
        headers: authHeaders(user.id),
      })
      .then((res) => {
        setNotifications(res.data.notifications || [])
        setTotal(res.data.total || 0)
        setUnreadCount(res.data.unread_count || 0)
        setTotalPages(res.data.total_pages || 0)
        setError(null)
      })
      .catch((err: any) => {
        setError(err?.response?.data?.error || err?.message || 'Failed to load notifications')
      })
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id, type, page, limit])

  useEffect(() => {
    fetchData()
    const timer = window.setInterval(fetchData, 60000)
    return () => window.clearInterval(timer)
  }, [fetchData])

  return {
    notifications,
    total,
    unreadCount,
    totalPages,
    loading,
    error,
    refetch: fetchData,
  }
}
