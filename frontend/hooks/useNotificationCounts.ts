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

export type NotificationCounts = {
  total_unread: number
  by_type: {
    payment: number
    milestone: number
    dispute: number
    system: number
  }
}

const INITIAL_COUNTS: NotificationCounts = {
  total_unread: 0,
  by_type: {
    payment: 0,
    milestone: 0,
    dispute: 0,
    system: 0,
  },
}

export function useNotificationCounts() {
  const { user, isLoaded } = useUser()
  const [totalUnread, setTotalUnread] = useState(0)
  const [byType, setByType] = useState(INITIAL_COUNTS.by_type)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchCounts = useCallback(() => {
    if (!isLoaded || !user?.id) return

    axios
      .get<NotificationCounts>(`${API_BASE}/notifications/counts`, {
        headers: authHeaders(user.id),
      })
      .then((res) => {
        setTotalUnread(res.data.total_unread || 0)
        setByType(res.data.by_type || INITIAL_COUNTS.by_type)
        setError(null)
      })
      .catch((err: any) => {
        setError(err?.response?.data?.error || err?.message || 'Failed to load notification counts')
      })
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => {
    fetchCounts()
    const timer = window.setInterval(fetchCounts, 30000)
    return () => window.clearInterval(timer)
  }, [fetchCounts])

  return { totalUnread, byType, loading, error, refetch: fetchCounts }
}
