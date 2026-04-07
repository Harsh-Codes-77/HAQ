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

export type CashflowMonth = { month: string; funded: number; released: number }

export function useMonthlyCashflow() {
  const { user, isLoaded } = useUser()
  const [months, setMonths] = useState<CashflowMonth[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) return
    setLoading(true)
    axios
      .get<{ months: CashflowMonth[] }>(`${API_BASE}/analytics/builder/monthly-cashflow`, { headers: authHeaders(user.id) })
      .then((r) => setMonths(r.data.months || []))
      .catch((e) => setError(e?.response?.data?.error || e.message))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => { fetchData() }, [fetchData])

  return { months, loading, error, refetch: fetchData }
}
