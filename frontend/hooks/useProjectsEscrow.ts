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

export type ProjectEscrow = {
  id: string
  title: string
  status: string
  total_amount: number
  escrow_amount: number
  released: number
  balance: number
  contractor_name: string | null
  total_milestones: number
  completed_milestones: number
}

export function useProjectsEscrow() {
  const { user, isLoaded } = useUser()
  const [projects, setProjects] = useState<ProjectEscrow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    if (!isLoaded || !user?.id) return
    setLoading(true)
    axios
      .get<{ projects: ProjectEscrow[] }>(`${API_BASE}/payments/projects-escrow`, { headers: authHeaders(user.id) })
      .then((r) => setProjects(r.data.projects || []))
      .catch((e) => setError(e?.response?.data?.error || e.message))
      .finally(() => setLoading(false))
  }, [isLoaded, user?.id])

  useEffect(() => { fetchData() }, [fetchData])

  return { projects, loading, error, refetch: fetchData }
}
