import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export type ActionItem = {
  type: string
  message: string
  action_url: string
  priority: 'high' | 'medium' | 'low'
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export function useContractorActionItems() {
  const { user, isLoaded } = useUser()
  const [items, setItems] = useState<ActionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) { setLoading(false); return }
    setLoading(true); setError(null)
    axios
      .get<{ items: ActionItem[] }>(`${API_BASE}/contractor/action-items`, { headers: authHeaders(user.id) })
      .then((res) => setItems(res.data.items || []))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => { fetchData() }, [fetchData])
  return { items, loading, error, retry: fetchData }
}
