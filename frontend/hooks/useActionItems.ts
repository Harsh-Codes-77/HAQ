import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export type ActionItem = {
  type: 'milestone_review' | 'dispute' | 'fund_escrow' | 'new_bids' | 'bid_expiring'
  message: string
  action_url: string
  urgency: 'high' | 'medium'
  icon?: string
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()

const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})

export function useActionItems() {
  const { user, isLoaded } = useUser()
  const [data, setData] = useState<ActionItem[]>([])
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
      .get<{ items: ActionItem[] }>(`${API_BASE}/builder/action-items`, { headers: authHeaders(user.id) })
      .then((res) => setData(res.data.items || []))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed to load action items'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  return { data, loading, error, retry: fetchData }
}
