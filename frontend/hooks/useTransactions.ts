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

export type Transaction = {
  id: string
  type: string
  amount: number
  platform_fee: number
  net_amount: number
  tds_amount: number
  status: string
  created_at: string
  project_id: string
  project_title: string
  milestone_title: string | null
  milestone_order: number | null
  contractor_name: string | null
}

export type TransactionFilters = {
  project_id: string
  type: string
  from_date: string
  to_date: string
  page: number
}

export function useTransactions(filters: TransactionFilters) {
  const { user, isLoaded } = useUser()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) return
    setLoading(true)
    const params = new URLSearchParams({
      project_id: filters.project_id,
      type: filters.type,
      from_date: filters.from_date,
      to_date: filters.to_date,
      page: String(filters.page),
      limit: '20',
    })
    axios
      .get<{ transactions: Transaction[]; total: number; total_pages: number; projects: { id: string; title: string }[] }>(
        `${API_BASE}/payments/transactions?${params}`,
        { headers: authHeaders(user.id) },
      )
      .then((r) => {
        setTransactions(r.data.transactions || [])
        setTotal(r.data.total || 0)
        setTotalPages(r.data.total_pages || 0)
        setProjects(r.data.projects || [])
      })
      .catch((e) => setError(e?.response?.data?.error || e.message))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id, filters.project_id, filters.type, filters.from_date, filters.to_date, filters.page])

  useEffect(() => { fetchData() }, [fetchData])

  return { transactions, projects, total, totalPages, loading, error, refetch: fetchData }
}
