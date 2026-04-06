import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export type Invitation = {
  id: string
  message?: string
  status: string
  created_at: string
  project_id: string
  project_title: string
  project_amount: number
  project_city?: string
  project_type?: string
  builder_name: string
  builder_city?: string
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export function useContractorInvitations() {
  const { user, isLoaded } = useUser()
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) { setLoading(false); return }
    setLoading(true); setError(null)
    axios
      .get<{ invitations: Invitation[] }>(`${API_BASE}/contractor/invitations`, { headers: authHeaders(user.id) })
      .then((res) => setInvitations(res.data.invitations || []))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  const decline = async (id: string) => {
    if (!user?.id) return
    await axios.put(`${API_BASE}/contractor/invitations/${id}/decline`, {}, { headers: authHeaders(user.id) })
    setInvitations((prev) => prev.filter((inv) => inv.id !== id))
  }

  const accept = async (id: string) => {
    if (!user?.id) return
    await axios.put(`${API_BASE}/contractor/invitations/${id}/accept`, {}, { headers: authHeaders(user.id) })
    setInvitations((prev) => prev.filter((inv) => inv.id !== id))
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchData() }, [fetchData])
  return { invitations, loading, error, retry: fetchData, decline, accept }
}
