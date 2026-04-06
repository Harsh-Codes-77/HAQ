import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export type RecentProject = {
  id: string
  title: string
  contractor_name: string | null
  contractor_rating: number | null
  escrow_amount: number
  status: 'open' | 'funded' | 'in_progress' | 'completed' | 'disputed' | 'cancelled'
  total_milestones: number
  completed_milestones: number
  updated_at: string
}

export type UpcomingDeadline = {
  id: string
  title: string
  project_name: string
  days_remaining: number
  completed: boolean
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()

const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})

export function useRecentProjects() {
  const { user, isLoaded } = useUser()
  const [projects, setProjects] = useState<RecentProject[]>([])
  const [deadlines, setDeadlines] = useState<UpcomingDeadline[]>([])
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
      .get<{ projects: RecentProject[]; deadlines?: UpcomingDeadline[] }>(`${API_BASE}/projects/my?limit=5&sort=updated_at`, { headers: authHeaders(user.id) })
      .then((res) => {
        setProjects(res.data.projects || [])
        setDeadlines(res.data.deadlines || [])
      })
      .catch((err) => setError(err?.response?.data?.error || err?.message || 'Failed to load projects'))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  return { projects, deadlines, loading, error, retry: fetchData }
}
