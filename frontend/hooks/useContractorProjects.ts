import { useCallback, useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'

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

export function useContractorProjects(statusFilter = 'all') {
  const { user, isLoaded } = useUser()
  const userId = user?.id || null
  const [projects, setProjects] = useState<ContractorProject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !userId) { setLoading(false); return }
    setLoading(true); setError(null)
    const params = statusFilter !== 'all' ? `?status=${statusFilter}` : ''
    api
      .get<{ projects: ContractorProject[] }>(`/contractor/projects${params}`, { headers: authHeaders(userId) })
      .then((res) => setProjects(res.data.projects || []))
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed'))
      .finally(() => setLoading(false))
  }, [isLoaded, statusFilter, userId])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData()
    }, 0)
    return () => clearTimeout(timer)
  }, [fetchData])
  return { projects, loading, error, retry: fetchData }
}
