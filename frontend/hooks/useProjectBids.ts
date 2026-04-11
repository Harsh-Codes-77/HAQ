import { useCallback, useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'

type UseProjectBidsFilters = {
  projectId?: string
  status?: string
  sort?: string
}

type BidStats = {
  total_bids: number
  active_bids: number
  lowest_bid: number | null
  highest_bid: number | null
  avg_bid: number
  project_budget: number
  avg_discount: string
}

export function useProjectBids({ projectId, status = 'active', sort = 'score' }: UseProjectBidsFilters) {
  const { user, isLoaded } = useUser()
  const [bids, setBids] = useState<any[]>([])
  const [stats, setStats] = useState<BidStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchProjectBids = useCallback(async () => {
    if (!projectId || !isLoaded || !user?.id) {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const params = new URLSearchParams({ status, sort })
      const response = await api.get(`/api/bids/project/${projectId}?${params.toString()}`, {
        headers: authHeaders(user.id),
      })

      setBids(response.data?.bids || [])
      setStats(response.data?.stats || null)
      setError(null)
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to load project bids')
    } finally {
      setLoading(false)
    }
  }, [isLoaded, projectId, sort, status, user?.id])

  useEffect(() => {
    void fetchProjectBids()
  }, [fetchProjectBids])

  return { bids, stats, loading, error, refetch: fetchProjectBids }
}
