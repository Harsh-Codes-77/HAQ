import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export type ContractorProject = {
  id: string
  title: string
  city: string
  project_type: string
  status: string
  total_amount: number
  builder_name: string
  builder_city?: string
  total_milestones: number
  completed_milestones: number
  my_total: number
  paid_value: number
  pending_value: number
  next_milestone: {
    id: string
    title: string
    amount: number
    deadline?: string
    days_remaining?: number
    status: string
  } | null
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export function useContractorProjects(statusFilter = 'all') {
  const { user, isLoaded } = useUser()
  const [projects, setProjects] = useState<ContractorProject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) { setLoading(false); return }
    setLoading(true); setError(null)
    const params = statusFilter !== 'all' ? `?status=${statusFilter}` : ''
    axios
      .get<{ projects: ContractorProject[] }>(`${API_BASE}/contractor/projects${params}`, { headers: authHeaders(user.id) })
      .then((res) => setProjects(res.data.projects || []))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id, statusFilter])

  useEffect(() => { fetchData() }, [fetchData])
  return { projects, loading, error, retry: fetchData }
}
