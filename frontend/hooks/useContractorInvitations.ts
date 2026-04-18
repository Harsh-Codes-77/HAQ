import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'

export type Invitation = {
  id: string
  message?: string
  status: string
  created_at: string
  project_id: string
  project_title: string
  project_amount: number
  project_city?: string
  project_type?: string
  project_status?: string
  builder_name: string
  builder_city?: string
}

type InvitationActionResponse = {
  success?: boolean
  invitation_id?: string
  project_id?: string
  project_status?: string
}

type ApiErrorPayload = {
  error?: string
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

const getErrorMessage = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    return (error.response?.data as ApiErrorPayload | undefined)?.error || error.message || 'Failed'
  }
  if (error instanceof Error) return error.message
  return 'Failed'
}

export function useContractorInvitations() {
  const { user, isLoaded } = useUser()
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async (): Promise<boolean> => {
    if (!isLoaded || !user?.id) {
      setLoading(false)
      return false
    }

    setLoading(true)
    setError(null)

    try {
      const res = await axios.get<{ invitations: Invitation[] }>(
        `${API_BASE}/contractor/invitations`,
        { headers: authHeaders(user.id) },
      )
      setInvitations(res.data.invitations || [])
      return true
    } catch (err: unknown) {
      setError(getErrorMessage(err))
      return false
    } finally {
      setLoading(false)
    }
  }, [isLoaded, user?.id])

  const decline = async (id: string): Promise<InvitationActionResponse> => {
    if (!user?.id) return { success: false }
    const res = await axios.put<InvitationActionResponse>(
      `${API_BASE}/contractor/invitations/${id}/decline`,
      {},
      { headers: authHeaders(user.id) },
    )
    setInvitations((prev) => prev.filter((inv) => inv.id !== id))
    return res.data
  }

  const accept = async (id: string): Promise<InvitationActionResponse> => {
    if (!user?.id) return { success: false }
    const res = await axios.put<InvitationActionResponse>(
      `${API_BASE}/contractor/invitations/${id}/accept`,
      {},
      { headers: authHeaders(user.id) },
    )
    setInvitations((prev) => prev.filter((inv) => inv.id !== id))
    return res.data
  }

  useEffect(() => { void fetchData() }, [fetchData])
  return { invitations, loading, error, retry: fetchData, decline, accept }
}
