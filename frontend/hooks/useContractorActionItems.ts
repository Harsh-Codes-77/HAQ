import { useCallback, useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'

export type ActionItem = {
  type: string
  message: string
  action_url: string
  priority: 'high' | 'medium' | 'low'
}

export function useContractorActionItems() {
  const { user, isLoaded } = useUser()
  const userId = user?.id || null
  const [items, setItems] = useState<ActionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !userId) { setLoading(false); return }
    setLoading(true); setError(null)
    api
      .get<{ items: ActionItem[] }>('/contractor/action-items', { headers: authHeaders(userId) })
      .then((res) => setItems(res.data.items || []))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed'))
      .finally(() => setLoading(false))
  }, [isLoaded, userId])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData()
    }, 0)
    return () => clearTimeout(timer)
  }, [fetchData])
  return { items, loading, error, retry: fetchData }
}
