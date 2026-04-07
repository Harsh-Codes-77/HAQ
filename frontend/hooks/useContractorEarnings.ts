import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

type EarningsSummary = {
  total_earned: number
  this_month_earned: number
  pending_release: number
  tds_deducted: number
  months: { month: string; earnings: number }[]
  project_breakdown: {
    project_id: string
    project_title: string
    total_value: number
    received: number
    pending: number
  }[]
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export function useContractorEarnings() {
  const { user, isLoaded } = useUser()
  const [data, setData] = useState<EarningsSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) { setLoading(false); return }
    setLoading(true); setError(null)
    axios
      .get<EarningsSummary>(`${API_BASE}/analytics/contractor/earnings-summary`, { headers: authHeaders(user.id) })
      .then((res) => setData(res.data))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => { fetchData() }, [fetchData])
  return { data, loading, error, retry: fetchData }
}
