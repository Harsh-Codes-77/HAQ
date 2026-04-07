import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

type BuilderSummary = {
  total_projects: number
  active_count: number
  this_month_projects: number
  active_escrow: number
  projects_with_escrow: number
  pending_milestones: number
  total_released: number
  this_month_released: number
  open_disputes: number
  unfunded_projects: number
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()

const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})

export function useBuilderSummary() {
  const { user, isLoaded } = useUser()
  const [data, setData] = useState<BuilderSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded) return
    if (!user?.id) {
      setLoading(false)
      setError('Unauthorized')
      return
    }

    setLoading(true)
    setError(null)

    axios
      .get<BuilderSummary>(`${API_BASE}/analytics/builder/summary`, { headers: authHeaders(user.id) })
      .then((res) => setData(res.data))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed to load summary'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  return { data, loading, error, retry: fetchData }
}
