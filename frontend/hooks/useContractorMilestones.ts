import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export type ContractorMilestone = {
  id: string
  title: string
  description?: string
  amount: number
  net_amount: number
  sequence_order: number
  deadline?: string
  status: string
  submitted_at?: string
  rejection_reason?: string
  proof_url?: string
  proof_description?: string
  project_title: string
  project_status: string
  days_remaining?: number
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export function useContractorMilestones(status: string = 'pending') {
  const { user, isLoaded } = useUser()
  const [milestones, setMilestones] = useState<ContractorMilestone[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) { setLoading(false); return }
    setLoading(true); setError(null)
    axios
      .get<{ milestones: ContractorMilestone[] }>(`${API_BASE}/contractor/milestones?status=${status}`, { headers: authHeaders(user.id) })
      .then((res) => setMilestones(res.data.milestones || []))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id, status])

  useEffect(() => { fetchData() }, [fetchData])
  return { milestones, loading, error, retry: fetchData }
}
