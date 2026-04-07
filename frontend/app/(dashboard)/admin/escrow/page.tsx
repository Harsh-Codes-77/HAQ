'use client'

import { abbreviateAmount } from '@/lib/format'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import toast from 'react-hot-toast'
import Link from 'next/link'
import { CheckCircle2, Clock, Search, Shield, Wallet, XCircle } from 'lucide-react'
import { gsap, useGSAP } from '@/lib/gsap'
import { AdminGuard } from '@/components/ui/AdminGuard'

type RequestStatus = 'pending_verification' | 'verified' | 'rejected' | 'all'

type FundingRequest = {
  id: string
  short_id: string
  project_id: string
  builder_id: string
  amount: number
  utr_number: string
  screenshot_url: string | null
  status: 'pending_verification' | 'verified' | 'rejected'
  rejection_reason: string | null
  created_at: string
  verified_at: string | null
  submitted_hours_ago: number
  project?: {
    id: string
    title: string
    status: string
  } | null
  builder?: {
    id: string
    full_name: string
    email: string
  } | null
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

const formatMoney = (value: number) => abbreviateAmount(Number(value || 0))

export default function AdminEscrowPage() {
  const { user } = useUser()
  const containerRef = useRef<HTMLDivElement>(null)

  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<RequestStatus>('pending_verification')
  const [search, setSearch] = useState('')
  const [requests, setRequests] = useState<FundingRequest[]>([])

  const [rejectingRequest, setRejectingRequest] = useState<FundingRequest | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const fetchRequests = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)

    try {
      const res = await axios.get<{ requests: FundingRequest[] }>(`${API_BASE}/admin/escrow/funding-requests`, {
        headers: authHeaders(user.id),
        params: { status: statusFilter },
      })
      setRequests(res.data.requests || [])
    } catch (err) {
      console.error('Failed to fetch funding requests:', err)
      toast.error('Failed to load escrow funding requests')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, user?.id])

  useEffect(() => {
    fetchRequests()
  }, [fetchRequests])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.escrow-card', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, stagger: 0.08, ease: 'power2.out' })
    gsap.fromTo('.escrow-row', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, stagger: 0.04, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, requests] })

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return requests

    return requests.filter((row) => {
      return (
        String(row.short_id || '').toLowerCase().includes(needle)
        || String(row.project?.title || '').toLowerCase().includes(needle)
        || String(row.builder?.full_name || '').toLowerCase().includes(needle)
        || String(row.utr_number || '').toLowerCase().includes(needle)
      )
    })
  }, [requests, search])

  const stats = useMemo(() => {
    const pending = requests.filter((row) => row.status === 'pending_verification')
    const verified = requests.filter((row) => row.status === 'verified')

    const pendingAmount = pending.reduce((sum, row) => sum + Number(row.amount || 0), 0)
    const avgPendingAge = pending.length
      ? pending.reduce((sum, row) => sum + Number(row.submitted_hours_ago || 0), 0) / pending.length
      : 0

    return {
      pendingCount: pending.length,
      pendingAmount,
      avgPendingAge,
      verifiedCount: verified.length,
    }
  }, [requests])

  const verifyRequest = async (requestId: string) => {
    if (!user?.id) return
    setActionLoading(requestId)
    try {
      await axios.put(`${API_BASE}/admin/escrow/${requestId}/verify`, {}, { headers: authHeaders(user.id) })
      toast.success('Funding request verified and project escrow updated')
      fetchRequests()
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? String(err.response?.data?.error || 'Failed to verify request')
        : 'Failed to verify request'
      toast.error(message)
    } finally {
      setActionLoading(null)
    }
  }

  const openReject = (request: FundingRequest) => {
    setRejectingRequest(request)
    setRejectionReason('')
  }

  const rejectRequest = async () => {
    if (!rejectingRequest || !user?.id) return
    if (!rejectionReason.trim()) {
      toast.error('Rejection reason is required')
      return
    }

    setActionLoading(rejectingRequest.id)
    try {
      await axios.put(
        `${API_BASE}/admin/escrow/${rejectingRequest.id}/reject`,
        { reason: rejectionReason.trim() },
        { headers: authHeaders(user.id) },
      )
      toast.success('Funding request rejected')
      setRejectingRequest(null)
      setRejectionReason('')
      fetchRequests()
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? String(err.response?.data?.error || 'Failed to reject request')
        : 'Failed to reject request'
      toast.error(message)
    } finally {
      setActionLoading(null)
    }
  }

  return (
    <AdminGuard allowedRoles={['super_admin', 'finance']}>
      <div ref={containerRef} className="space-y-6">
        <div className="border-b border-border/50 pb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">
                <Wallet className="w-4 h-4 text-blue-500" />
              </div>
              <span className="text-xs font-mono font-semibold text-blue-500 uppercase tracking-widest">Escrow Verification</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">Funding Request Queue</h1>
            <p className="text-muted text-sm mt-1">Verify submitted UTR proofs before escrow gets activated.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="escrow-card bg-surface border border-border/60 rounded-2xl p-5">
            <p className="text-xs uppercase tracking-wider text-muted mb-2">Pending Verification</p>
            <p className="font-syne text-3xl font-bold text-orange-500">{stats.pendingCount}</p>
          </div>
          <div className="escrow-card bg-surface border border-border/60 rounded-2xl p-5">
            <p className="text-xs uppercase tracking-wider text-muted mb-2">Pending Amount</p>
            <p className="font-syne text-3xl font-bold text-text">{formatMoney(stats.pendingAmount)}</p>
          </div>
          <div className="escrow-card bg-surface border border-border/60 rounded-2xl p-5">
            <p className="text-xs uppercase tracking-wider text-muted mb-2">Avg Pending Age</p>
            <p className="font-syne text-3xl font-bold text-text">{Math.round(stats.avgPendingAge)}h</p>
          </div>
          <div className="escrow-card bg-surface border border-border/60 rounded-2xl p-5">
            <p className="text-xs uppercase tracking-wider text-muted mb-2">Verified</p>
            <p className="font-syne text-3xl font-bold text-green">{stats.verifiedCount}</p>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by request id, project, builder, or UTR..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-card border border-border/50 text-sm text-text"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as RequestStatus)}
            className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-sm text-text min-w-[220px]"
          >
            <option value="pending_verification">Pending Verification</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            <option value="all">All</option>
          </select>
        </div>

        <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <Shield className="w-12 h-12 text-border mx-auto mb-4" />
              <p className="font-syne font-semibold text-lg text-text">No funding requests found</p>
              <p className="text-muted text-sm mt-1">Adjust your filters and try again.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                    <th className="px-6 py-4 border-b border-border/50">Request</th>
                    <th className="px-6 py-4 border-b border-border/50">Project / Builder</th>
                    <th className="px-6 py-4 border-b border-border/50">Amount / UTR</th>
                    <th className="px-6 py-4 border-b border-border/50">Age</th>
                    <th className="px-6 py-4 border-b border-border/50">Status</th>
                    <th className="px-6 py-4 border-b border-border/50 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filtered.map((row) => (
                    <tr key={row.id} className="escrow-row hover:bg-card/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-mono text-xs text-muted">{row.short_id}</p>
                        <p className="text-xs text-muted mt-1">{new Date(row.created_at).toLocaleString('en-IN')}</p>
                      </td>
                      <td className="px-6 py-4">
                        <Link href={`/admin/projects/${row.project_id}`} className="font-syne font-semibold text-text hover:text-primary transition-colors">
                          {row.project?.title || row.project_id}
                        </Link>
                        <p className="text-xs text-muted mt-1">{row.builder?.full_name || row.builder_id}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-mono text-sm font-semibold text-text">{formatMoney(row.amount)}</p>
                        <p className="text-xs text-muted mt-1">UTR: {row.utr_number || '—'}</p>
                        {row.screenshot_url && (
                          <a href={row.screenshot_url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline mt-1 inline-block">
                            View Proof
                          </a>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                          <Clock className="w-3.5 h-3.5" /> {row.submitted_hours_ago}h
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          row.status === 'verified'
                            ? 'bg-green/10 text-green border-green/20'
                            : row.status === 'rejected'
                              ? 'bg-red/10 text-red border-red/20'
                              : 'bg-orange-500/10 text-orange-500 border-orange-500/20'
                        }`}>
                          {row.status}
                        </span>
                        {row.rejection_reason && (
                          <p className="text-[11px] text-red mt-1 max-w-[220px] truncate" title={row.rejection_reason}>
                            {row.rejection_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {row.status === 'pending_verification' ? (
                          <div className="inline-flex gap-2">
                            <button
                              onClick={() => verifyRequest(row.id)}
                              disabled={actionLoading === row.id}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green text-bg text-xs font-bold disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                            </button>
                            <button
                              onClick={() => openReject(row)}
                              disabled={actionLoading === row.id}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red/10 border border-red/20 text-red text-xs font-bold disabled:opacity-60"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">No actions</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {rejectingRequest && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-surface border border-border/60 rounded-2xl p-6">
              <h3 className="font-syne text-xl font-bold text-text mb-2">Reject Funding Request</h3>
              <p className="text-sm text-muted mb-4">
                Request {rejectingRequest.short_id} for {formatMoney(rejectingRequest.amount)}
              </p>

              <textarea
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Provide a clear rejection reason"
                className="w-full h-24 px-3 py-2 rounded-xl bg-card border border-border/50 text-sm text-text resize-none"
              />

              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={() => {
                    setRejectingRequest(null)
                    setRejectionReason('')
                  }}
                  className="px-4 py-2 rounded-xl border border-border/50 text-sm text-muted hover:text-text"
                >
                  Cancel
                </button>
                <button
                  onClick={rejectRequest}
                  disabled={actionLoading === rejectingRequest.id || !rejectionReason.trim()}
                  className="px-4 py-2 rounded-xl bg-red text-white text-sm font-semibold disabled:opacity-60"
                >
                  Reject Request
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminGuard>
  )
}
