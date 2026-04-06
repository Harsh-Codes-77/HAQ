'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export interface ContractorFilters {
  search: string
  city: string
  specialization: string
  min_rating: string
  gst_only: boolean
  insurance_only: boolean
  sort: string
  page: number
}

export interface ContractorCard {
  id: string
  full_name: string
  city: string | null
  state: string | null
  profile_photo_url: string | null
  rating: number
  review_count: number
  specializations: string[]
  bio: string | null
  gst_verified: boolean
  aadhaar_verified: boolean
  insurance_verified: boolean
  bocw_verified: boolean
  available_for_work: boolean
  total_projects: number
  active_projects: number
  on_time_rate: number
  total_value_handled: number
  latest_review: {
    comment: string | null
    created_at: string
    reviewer_first_name: string
  } | null
  created_at: string
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})

export function useContractors(filters: ContractorFilters) {
  const { user, isLoaded } = useUser()

  const [contractors, setContractors] = useState<ContractorCard[]>([])
  const [cities, setCities] = useState<string[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    let isCancelled = false

    const fetchContractors = async () => {
      if (!isLoaded || !user?.id) return

      setLoading(true)
      try {
        const params = new URLSearchParams({
          search: filters.search,
          city: filters.city,
          specialization: filters.specialization,
          min_rating: filters.min_rating,
          gst_only: String(filters.gst_only),
          insurance_only: String(filters.insurance_only),
          sort: filters.sort,
          page: String(filters.page),
          limit: '12',
        })

        const response = await axios.get<{
          contractors: ContractorCard[]
          total: number
          total_pages: number
          cities?: string[]
        }>(`${API_BASE}/contractors?${params.toString()}`, {
          headers: authHeaders(user.id),
        })

        if (isCancelled) return

        setContractors(response.data.contractors || [])
        setTotal(response.data.total || 0)
        setTotalPages(response.data.total_pages || 0)
        setCities(response.data.cities || [])
        setError(null)
      } catch (err: unknown) {
        if (isCancelled) return
        if (axios.isAxiosError(err)) {
          const data = err.response?.data
          const hasData = data && typeof data === 'object' && Object.keys(data).length > 0
          console.error(
            'useContractors error:',
            hasData ? data : `HTTP ${err.response?.status} ${err.response?.statusText} — ${err.message}`,
          )
          setError(data?.error || err.message || 'Failed to load contractors')
        } else {
          console.error('useContractors error:', err)
          setError('Failed to load contractors')
        }
      } finally {
        if (!isCancelled) setLoading(false)
      }
    }

    fetchContractors()

    return () => {
      isCancelled = true
    }
  }, [
    filters.search,
    filters.city,
    filters.specialization,
    filters.min_rating,
    filters.gst_only,
    filters.insurance_only,
    filters.sort,
    filters.page,
    isLoaded,
    user?.id,
    refreshTick,
  ])

  return {
    contractors,
    cities,
    total,
    totalPages,
    loading,
    error,
    refetch: () => setRefreshTick((n) => n + 1),
  }
}
