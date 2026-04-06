import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export type PublicProject = {
  id: string
  title: string
  description?: string
  project_type: string
  city: string
  state?: string
  total_amount: number
  start_date?: string
  end_date?: string
  created_at: string
  days_since_posted: number
  requirements?: any
  note_to_contractors?: string
  builder_name: string
  builder_city?: string
  milestone_count: number
  milestone_previews: string[]
  has_applied: boolean
  application_status?: string
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

type Filters = {
  search?: string
  city?: string
  type?: string
  budget_range?: string
  sort?: string
  page?: number
}

export function useBrowseProjects(filters: Filters = {}) {
  const { user, isLoaded } = useUser()
  const [projects, setProjects] = useState<PublicProject[]>([])
  const [total, setTotal] = useState(0)
  const [cities, setCities] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) { setLoading(false); return }
    setLoading(true); setError(null)

    const params = new URLSearchParams()
    if (filters.search) params.set('search', filters.search)
    if (filters.city && filters.city !== 'all') params.set('city', filters.city)
    if (filters.type && filters.type !== 'all') params.set('type', filters.type)
    if (filters.budget_range && filters.budget_range !== 'all') params.set('budget_range', filters.budget_range)
    if (filters.sort) params.set('sort', filters.sort)
    if (filters.page) params.set('page', String(filters.page))

    axios
      .get<{ projects: PublicProject[]; total: number; cities: string[] }>
        (`${API_BASE}/projects/public?${params.toString()}`, { headers: authHeaders(user.id) })
      .then((res) => {
        setProjects(res.data.projects || [])
        setTotal(res.data.total || 0)
        setCities(res.data.cities || [])
      })
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id, JSON.stringify(filters)])

  useEffect(() => { fetchData() }, [fetchData])
  return { projects, total, cities, loading, error, retry: fetchData }
}
