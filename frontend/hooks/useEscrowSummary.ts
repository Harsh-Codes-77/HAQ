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

export type EscrowSummary = {
  total_in_escrow: number
  total_released: number
  total_fees: number
  total_tds: number
  net_paid: number
  projects_count: number
}

export function useEscrowSummary() {
  const { user, isLoaded } = useUser()
  const [data, setData] = useState<EscrowSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) return
    setLoading(true)
    axios
      .get<EscrowSummary>(`${API_BASE}/payments/escrow-summary`, { headers: authHeaders(user.id) })
      .then((r) => setData(r.data))
      .catch((e) => setError(e?.response?.data?.error || e.message))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => { fetchData() }, [fetchData])

  return { data, loading, error, refetch: fetchData }
}
