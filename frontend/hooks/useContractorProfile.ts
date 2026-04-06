'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export interface ContractorProfile {
  id: string
  full_name: string
  city: string | null
  state: string | null
  profile_photo_url: string | null
  rating: number
  specializations: string[]
  bio: string | null
  gst_number: string | null
  gst_masked: string | null
  gst_verified: boolean
  aadhaar_verified: boolean
  insurance_verified: boolean
  bocw_verified: boolean
  available_for_work: boolean
  response_rate: number
  created_at: string
  company_name?: string | null
  review_count: number
  avg_rating: number
  total_projects: number
  active_projects: number
  on_time_rate: number
  total_value_handled: number
  repeat_rate: number
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})

export function useContractorProfile(contractorId?: string) {
  const { user, isLoaded } = useUser()

  const [contractor, setContractor] = useState<ContractorProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    let isCancelled = false

    const fetchProfile = async () => {
      if (!contractorId || !isLoaded || !user?.id) return

      setLoading(true)
      try {
        const response = await axios.get<ContractorProfile>(`${API_BASE}/contractors/${contractorId}`, {
          headers: authHeaders(user.id),
        })

        if (isCancelled) return

        setContractor(response.data)
        setError(null)
      } catch (err: unknown) {
        if (isCancelled) return
        console.error('useContractorProfile error:', axios.isAxiosError(err) ? err.response?.data || err.message : err)
        setError(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to load contractor profile')
      } finally {
        if (!isCancelled) setLoading(false)
      }
    }

    fetchProfile()

    return () => {
      isCancelled = true
    }
  }, [contractorId, isLoaded, user?.id, refreshTick])

  return {
    contractor,
    loading,
    error,
    refetch: () => setRefreshTick((n) => n + 1),
  }
}
