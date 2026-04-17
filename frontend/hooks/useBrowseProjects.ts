import { useCallback, useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'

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
  total_bids?: number
  lowest_bid?: number | null
  highest_bid?: number | null
  bidding_closed_at?: string | null
  bid_deadline?: string | null
  bidding_enabled?: boolean
  minimum_bid_amount?: number | null
  my_bid_id?: string | null
  my_bid_amount?: number | null
  my_bid_status?: 'active' | 'accepted' | 'rejected' | 'withdrawn' | 'expired' | null
  my_bid_created_at?: string | null
}

type Filters = {
  search?: string
  city?: string
  type?: string
  budget_range?: string
  sort?: string
  page?: number
  poll_interval_ms?: number
}

export function useBrowseProjects(filters: Filters = {}) {
  const { user, isLoaded } = useUser()
  const [projects, setProjects] = useState<PublicProject[]>([])
  const [total, setTotal] = useState(0)
  const [cities, setCities] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    if (!isLoaded || !user?.id) { setLoading(false); return }
    setLoading(true)
    setError(null)

    const params = new URLSearchParams()
    if (filters.search) params.set('search', filters.search)
    if (filters.city && filters.city !== 'all') params.set('city', filters.city)
    if (filters.type && filters.type !== 'all') params.set('type', filters.type)
    if (filters.budget_range && filters.budget_range !== 'all') params.set('budget_range', filters.budget_range)
    if (filters.sort) params.set('sort', filters.sort)
    if (filters.page) params.set('page', String(filters.page))

    try {
      const [projectsResponse, myBidsResponse] = await Promise.all([
        api.get<{ projects: PublicProject[]; total: number; cities: string[] }>(
          `/api/projects/public?${params.toString()}`,
          { headers: authHeaders(user.id) },
        ),
        api
          .get('/api/bids/my?status=all&page=1&limit=200', { headers: authHeaders(user.id) })
          .catch(() => ({ data: { bids: [] } })),
      ])

      const myBidByProjectId = new Map<string, any>()
      for (const bid of myBidsResponse.data?.bids || []) {
        const projectId = bid.project?.id || bid.project_id
        if (projectId) {
          myBidByProjectId.set(String(projectId), bid)
        }
      }

      const mergedProjects = (projectsResponse.data.projects || []).map((project) => {
        const ownBid = myBidByProjectId.get(project.id)
        return {
          ...project,
          my_bid_id: ownBid?.id ?? project.my_bid_id ?? null,
          my_bid_amount: ownBid?.bid_amount ?? project.my_bid_amount ?? null,
          my_bid_status: ownBid?.status ?? project.my_bid_status ?? null,
          my_bid_created_at: ownBid?.created_at ?? project.my_bid_created_at ?? null,
        }
      })

      setProjects(mergedProjects)
      setTotal(projectsResponse.data.total || 0)
      setCities(projectsResponse.data.cities || [])
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Failed')
    } finally {
      setLoading(false)
    }
  }, [
    filters.budget_range,
    filters.city,
    filters.page,
    filters.search,
    filters.sort,
    filters.type,
    isLoaded,
    user?.id,
  ])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  useEffect(() => {
    if (!isLoaded || !user?.id) return

    const intervalMs = Math.max(5000, Number(filters.poll_interval_ms || 20000))
    const id = window.setInterval(() => {
      void fetchData()
    }, intervalMs)

    return () => {
      window.clearInterval(id)
    }
  }, [fetchData, filters.poll_interval_ms, isLoaded, user?.id])

  return { projects, total, cities, loading, error, retry: fetchData }
}
