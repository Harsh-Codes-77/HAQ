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

export type SettingsProfile = {
  id: string
  clerk_id: string
  full_name: string
  email: string
  phone: string | null
  city: string | null
  state: string | null
  bio: string | null
  company_name: string | null
  profile_photo_url: string | null
  aadhaar_verified: boolean | null
  gst_number: string | null
  pan_number: string | null
  pan_verified: boolean | null
  bank_account_holder: string | null
  bank_name: string | null
  bank_account_masked: string | null
  bank_ifsc: string | null
  bank_account_type: 'savings' | 'current' | 'od' | null
}

export function useSettings() {
  const { user, isLoaded } = useUser()
  const [profile, setProfile] = useState<SettingsProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) return

    setLoading(true)

    axios
      .get<{ profile: SettingsProfile }>(`${API_BASE}/settings/profile`, {
        headers: authHeaders(user.id),
      })
      .then((res) => {
        setProfile(res.data.profile)
        setError(null)
      })
      .catch((err: any) => {
        setError(err?.response?.data?.error || err?.message || 'Failed to load settings')
      })
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  return {
    profile,
    loading,
    error,
    refetch: fetchData,
  }
}
