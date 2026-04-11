import { useCallback, useEffect, useMemo, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'

export type MyBid = {
  id: string
  bid_amount: number
  original_budget: number
  discount_percentage: number | null
  proposed_duration_days: number
  status: 'active' | 'accepted' | 'rejected' | 'withdrawn' | 'expired'
  score: number | null
  selected_at: string | null
  created_at: string
  expires_at: string | null
  project_id?: string
  project_title?: string
  project_type?: string
  project_city?: string
  project_budget?: number
  project_status?: string
  total_competing_bids?: number
  lowest_competing_bid?: number | null
  is_lowest_bid?: boolean
}

type UseMyBidsFilters = {
  status?: string
  page?: number
  limit?: number
  enabled?: boolean
}

type MyBidsStats = {
  active: number
  won: number
  rejected: number
  withdrawn: number
  win_rate: number
}

export function useMyBids(filters: UseMyBidsFilters = {}) {
  const { user, isLoaded } = useUser()
  const [bids, setBids] = useState<MyBid[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [stats, setStats] = useState<MyBidsStats>({
    active: 0,
    won: 0,
    rejected: 0,
    withdrawn: 0,
    win_rate: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const status = filters.status || 'all'
  const page = filters.page || 1
  const limit = filters.limit || 20
  const enabled = filters.enabled ?? true

  const fetchBids = useCallback(async () => {
    if (!enabled || !isLoaded || !user?.id) {
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const params = new URLSearchParams({
        status,
        page: String(page),
        limit: String(limit),
      })

      const response = await api.get(`/api/bids/my?${params.toString()}`, {
        headers: authHeaders(user.id),
      })

      const nextBids = (response.data?.bids || []) as MyBid[]
      setBids(nextBids)
      setTotal(Number(response.data?.total || 0))
      setTotalPages(Math.max(1, Number(response.data?.total_pages || 1)))

      // Stats are derived from the loaded list for fast UI updates.
      const won = nextBids.filter((bid) => bid.status === 'accepted').length
      const rejected = nextBids.filter((bid) => bid.status === 'rejected').length
      const active = nextBids.filter((bid) => bid.status === 'active').length
      const withdrawn = nextBids.filter((bid) => bid.status === 'withdrawn').length

      setStats({
        active,
        won,
        rejected,
        withdrawn,
        win_rate: won + rejected > 0 ? Math.round((won / (won + rejected)) * 100) : 0,
      })
      setError(null)
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to load bids')
    } finally {
      setLoading(false)
    }
  }, [enabled, isLoaded, limit, page, status, user?.id])

  useEffect(() => {
    void fetchBids()
  }, [fetchBids])

  const activeCount = useMemo(() => bids.filter((bid) => bid.status === 'active').length, [bids])

  return {
    bids,
    total,
    totalPages,
    stats,
    activeCount,
    loading,
    error,
    refetch: fetchBids,
  }
}
