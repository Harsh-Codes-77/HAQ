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

export type DisputeCounts = {
  open: number
  under_review: number
  resolved: number
  total: number
}

export function useDisputeCounts(enabled = true) {
  const { user, isLoaded } = useUser()
  const [counts, setCounts] = useState<DisputeCounts>({ open: 0, under_review: 0, resolved: 0, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchCounts = useCallback(() => {
    if (!enabled) {
      setLoading(false)
      setError(null)
      return
    }
    if (!isLoaded || !user?.id) return

    axios
      .get<DisputeCounts>(`${API_BASE}/disputes/my/counts`, { headers: authHeaders(user.id) })
      .then((res) => {
        setCounts(res.data)
        setError(null)
      })
      .catch((err: any) => {
        setError(err?.response?.data?.error || err?.message || 'Failed to load dispute counts')
      })
      .finally(() => setLoading(false))
  }, [enabled, isLoaded, user?.id])

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }
    fetchCounts()
    const timer = window.setInterval(fetchCounts, 30000)
    return () => window.clearInterval(timer)
  }, [enabled, fetchCounts])

  return { counts, loading, error, refetch: fetchCounts }
}
