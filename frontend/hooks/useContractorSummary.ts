import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

type ContractorSummary = {
  active_projects: number
  total_earned: number
  this_month_earned: number
  pending_approval: number
  profile_completion: number
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export function useContractorSummary() {
  const { user, isLoaded } = useUser()
  const [data, setData] = useState<ContractorSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) { setLoading(false); return }
    setLoading(true); setError(null)
    axios
      .get<ContractorSummary>(`${API_BASE}/analytics/contractor/summary`, { headers: authHeaders(user.id) })
      .then((res) => setData(res.data))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => { fetchData() }, [fetchData])
  return { data, loading, error, retry: fetchData }
}
