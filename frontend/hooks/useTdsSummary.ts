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

export type TdsContractor = {
  contractor_id: string
  contractor_name: string
  pan_verified: boolean
  total_paid: number
  tds_deducted: number
  payment_count: number
}

export function useTdsSummary(fy: string) {
  const { user, isLoaded } = useUser()
  const [contractors, setContractors] = useState<TdsContractor[]>([])
  const [totalTds, setTotalTds] = useState(0)
  const [totalPayments, setTotalPayments] = useState(0)
  const [currentFy, setCurrentFy] = useState(fy)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) return
    setLoading(true)
    axios
      .get<{ contractors: TdsContractor[]; total_tds: number; total_payments: number; fy: string }>(
        `${API_BASE}/payments/tds-summary?fy=${fy}`,
        { headers: authHeaders(user.id) },
      )
      .then((r) => {
        setContractors(r.data.contractors || [])
        setTotalTds(r.data.total_tds || 0)
        setTotalPayments(r.data.total_payments || 0)
        setCurrentFy(r.data.fy || fy)
      })
      .catch((e) => setError(e?.response?.data?.error || e.message))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id, fy])

  useEffect(() => { fetchData() }, [fetchData])

  return { contractors, totalTds, totalPayments, currentFy, loading, error, refetch: fetchData }
}
