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

export type AdminSidebarCounts = {
  open_disputes: number
  pending_kyc: number
  pending_escrow_verifications: number
  flagged_transactions: number
}

const INITIAL_COUNTS: AdminSidebarCounts = {
  open_disputes: 0,
  pending_kyc: 0,
  pending_escrow_verifications: 0,
  flagged_transactions: 0,
}

export function useAdminSidebarCounts(enabled = true) {
  const { user, isLoaded } = useUser()
  const clerkId = user?.id || null
  const [counts, setCounts] = useState<AdminSidebarCounts>(INITIAL_COUNTS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => {
    if (!enabled || !isLoaded || !clerkId) return

    let isActive = true
    const fetchCounts = async () => {
      setLoading(true)

      try {
        const res = await axios.get<AdminSidebarCounts>(`${API_BASE}/admin/sidebar-counts`, {
          headers: authHeaders(clerkId),
        })

        if (!isActive) return

        setCounts({
          open_disputes: Number(res.data.open_disputes || 0),
          pending_kyc: Number(res.data.pending_kyc || 0),
          pending_escrow_verifications: Number(res.data.pending_escrow_verifications || 0),
          flagged_transactions: Number(res.data.flagged_transactions || 0),
        })
        setError(null)
      } catch (err: unknown) {
        if (!isActive) return

        if (axios.isAxiosError(err)) {
          setError(String(err.response?.data?.error || err.message || 'Failed to load admin sidebar counts'))
        } else {
          setError('Failed to load admin sidebar counts')
        }
      } finally {
        if (isActive) setLoading(false)
      }
    }

    const scheduleFetch = () => {
      // Defer execution to avoid sync state updates inside the effect body.
      void Promise.resolve().then(fetchCounts)
    }

    scheduleFetch()
    const timer = window.setInterval(scheduleFetch, 30000)

    return () => {
      isActive = false
      window.clearInterval(timer)
    }
  }, [enabled, isLoaded, clerkId, refreshToken])

  const refetch = useCallback(() => {
    setRefreshToken((prev) => prev + 1)
  }, [])

  const effectiveLoading = enabled ? loading : false
  const effectiveError = enabled ? error : null

  return { counts, loading: effectiveLoading, error: effectiveError, refetch }
}
