import { useCallback, useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import api, { authHeaders } from '@/lib/axios'

type UseProjectBidsFilters = {
  projectId?: string
  status?: string
  sort?: string
  poll_interval_ms?: number
}

export type BidMessage = {
  id: string
  message: string
  is_read?: boolean
  created_at: string
  sender?: {
    id: string
    full_name: string
    role: string
    profile_photo_url?: string | null
  }
}

export type ProjectBid = {
  id: string
  bid_amount: number
  original_budget?: number | null
  discount_percentage?: number | null
  cover_message?: string | null
  approach?: string | null
  proposed_duration_days: number
  proposed_start_date?: string | null
  proposed_end_date?: string | null
  proposed_milestones?: Array<{
    milestone_id?: string
    proposed_amount?: number
    note?: string
  }> | null
  status: 'active' | 'accepted' | 'rejected' | 'withdrawn' | 'expired'
  score?: number | null
  selected_at?: string | null
  rejected_at?: string | null
  rejection_reason?: string | null
  expires_at?: string | null
  created_at: string
  contractor?: {
    id: string
    full_name: string
    city?: string | null
    state?: string | null
    rating?: number | null
    total_reviews?: number | null
    profile_photo_url?: string | null
    specializations?: string[] | null
    bio?: string | null
    aadhaar_verified?: boolean | null
    gst_number?: string | null
    bocw_verified?: boolean | null
    insurance_verified?: boolean | null
    profile_completion?: number | null
    years_experience?: number | null
    experience_level?: string | null
  } | null
  contractor_name?: string | null
  contractor_rating?: number | null
  contractor_city?: string | null
  contractor_photo?: string | null
  contractor_specializations?: string[]
  contractor_aadhaar_verified?: boolean | null
  contractor_gst_verified?: boolean
  contractor_reviews?: number | null
  savings_amount?: number
  messages?: BidMessage[]
  rank_position?: number | null
  total_ranked?: number | null
}

type BidStats = {
  total_bids: number
  active_bids: number
  lowest_bid: number | null
  highest_bid: number | null
  avg_bid: number
  project_budget: number
  notified_contractors?: number
  avg_discount: string
}

export function useProjectBids({
  projectId,
  status = 'active',
  sort = 'score',
  poll_interval_ms = 15000,
}: UseProjectBidsFilters) {
  const { user, isLoaded } = useUser()
  const [bids, setBids] = useState<ProjectBid[]>([])
  const [stats, setStats] = useState<BidStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchProjectBids = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false

    if (!projectId || !isLoaded || !user?.id) {
      if (!silent) {
        setLoading(false)
      }
      return null
    }

    if (!silent) {
      setLoading(true)
    }

    try {
      const params = new URLSearchParams({ status, sort })
      const response = await api.get(`/bids/project/${projectId}?${params.toString()}`, {
        headers: authHeaders(user.id),
      })

      const payload = {
        bids: (response.data?.bids || []) as ProjectBid[],
        stats: (response.data?.stats || null) as BidStats | null,
      }

      setBids(payload.bids)
      setStats(payload.stats)
      setError(null)
      return payload
    } catch (err: unknown) {
      setError(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to load project bids')
      return null
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }, [isLoaded, projectId, sort, status, user?.id])

  useEffect(() => {
    void fetchProjectBids()
  }, [fetchProjectBids])

  useEffect(() => {
    if (!projectId || !isLoaded || !user?.id) return

    const intervalMs = Math.max(5000, Number(poll_interval_ms || 15000))
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return
      }

      void fetchProjectBids({ silent: true })
    }, intervalMs)

    return () => {
      window.clearInterval(id)
    }
  }, [fetchProjectBids, isLoaded, poll_interval_ms, projectId, user?.id])

  return { bids, stats, loading, error, refetch: fetchProjectBids }
}
