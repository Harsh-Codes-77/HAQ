import { useCallback, useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'

type ContractorSummary = {
  active_projects: number
  total_earned: number
  this_month_earned: number
  pending_approval: number
  profile_completion: number
}

export function useContractorSummary() {
  const { user, isLoaded } = useUser()
  const userId = user?.id || null
  const [data, setData] = useState<ContractorSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !userId) { setLoading(false); return }
    setLoading(true); setError(null)
    api
      .get<ContractorSummary>('/analytics/contractor/summary', { headers: authHeaders(userId) })
      .then((res) => setData(res.data))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [isLoaded, userId])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData()
    }, 0)
    return () => clearTimeout(timer)
  }, [fetchData])
  return { data, loading, error, retry: fetchData }
}
