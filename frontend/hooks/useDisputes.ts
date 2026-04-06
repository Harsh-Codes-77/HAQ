'use client'

import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export type DisputeItem = {
  id: string
  short_id: string
  status: 'open' | 'under_review' | 'resolved_builder' | 'resolved_contractor' | 'escalated' | 'withdrawn'
  description: string
  evidence_urls: string[]
  created_at: string
  resolved_at: string | null
  resolution_notes: string | null
  project_id: string
  milestone_id: string | null
  project_title: string
  milestone_title: string | null
  milestone_amount: number | null
  milestone_status: string | null
}

export type DisputesFilterParams = {
  status: string
  project_id: string
  sort: 'newest' | 'oldest' | 'urgent'
  page: number
  limit?: number
}

export type DisputesProjectOption = {
  id: string
  title: string
}

type DisputesApiResponse = {
  disputes: DisputeItem[]
  total: number
  page: number
  total_pages: number
  projects: DisputesProjectOption[]
}

export function useDisputes(filters: DisputesFilterParams) {
  const { user, isLoaded } = useUser()
  const [disputes, setDisputes] = useState<DisputeItem[]>([])
  const [projects, setProjects] = useState<DisputesProjectOption[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) return

    setLoading(true)

    const params = new URLSearchParams({
      status: filters.status,
      project_id: filters.project_id,
      sort: filters.sort,
      page: String(filters.page),
      limit: String(filters.limit || 10),
    })

    axios
      .get<DisputesApiResponse>(`${API_BASE}/disputes/my?${params.toString()}`, { headers: authHeaders(user.id) })
      .then((res) => {
        setDisputes(res.data.disputes || [])
        setProjects(res.data.projects || [])
        setTotal(res.data.total || 0)
        setTotalPages(res.data.total_pages || 0)
        setError(null)
      })
      .catch((err: any) => {
        setError(err?.response?.data?.error || err?.message || 'Failed to load disputes')
      })
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id, filters.status, filters.project_id, filters.sort, filters.page, filters.limit])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  return {
    disputes,
    projects,
    total,
    totalPages,
    loading,
    error,
    refetch: fetchData,
  }
}
