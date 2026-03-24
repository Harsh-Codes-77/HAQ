'use client'

import { useRef, useState, useEffect, useCallback } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { Shield, Gavel, CheckCircle2, X } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'

interface Dispute {
  id: string
  description: string
  status: string
  resolution_notes: string | null
  evidence_urls: string[] | null
  created_at: string
  resolved_at: string | null
  project: { id: string; title: string } | null
  raised_by_user: { id: string; full_name: string; email: string; role: string } | null
}

export default function AdminDisputesPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  const router = useRouter()

  const [disputes, setDisputes] = useState<Dispute[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const limit = 15

  // Resolve modal
  const [resolveModalOpen, setResolveModalOpen] = useState(false)
  const [selectedDispute, setSelectedDispute] = useState<Dispute | null>(null)
  const [resolution, setResolution] = useState<'resolved_builder' | 'resolved_contractor'>('resolved_builder')
  const [notes, setNotes] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const role = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string)

  useEffect(() => {
    if (role && role !== 'admin') router.replace('/builder')
  }, [role, router])

  const fetchDisputes = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const res = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/disputes`, {
        headers: { Authorization: `Bearer ${user.id}` },
        params: { status: statusFilter, page, limit }
      })
      setDisputes(res.data.disputes || [])
      setTotal(res.data.total || 0)
    } catch (err) {
      console.error('Failed to fetch disputes:', err)
      toast.error('Failed to load disputes')
    } finally {
      setLoading(false)
    }
  }, [user?.id, statusFilter, page])

  useEffect(() => { fetchDisputes() }, [fetchDisputes])

  useGSAP(() => {
    if (loading) return
    gsap.from('.dispute-row', {
      y: 20, opacity: 0, duration: 0.4, stagger: 0.05, ease: 'power2.out'
    })
  }, { scope: containerRef, dependencies: [loading, disputes] })

  const handleResolve = async () => {
    if (!selectedDispute) return
    setActionLoading(true)
    try {
      await axios.put(
        `${process.env.NEXT_PUBLIC_API_URL}/api/admin/disputes/${selectedDispute.id}/resolve`,
        { resolution, notes },
        { headers: { Authorization: `Bearer ${user?.id}` } }
      )
      toast.success('Dispute resolved successfully')
      setResolveModalOpen(false)
      setNotes('')
      fetchDisputes()
    } catch (err) {
      toast.error('Failed to resolve dispute')
    } finally {
      setActionLoading(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; text: string; label: string }> = {
      open: { bg: 'bg-red/10', text: 'text-red', label: 'Open' },
      under_review: { bg: 'bg-primary/10', text: 'text-primary', label: 'Under Review' },
      resolved_builder: { bg: 'bg-green/10', text: 'text-green', label: 'Resolved (Builder)' },
      resolved_contractor: { bg: 'bg-green/10', text: 'text-green', label: 'Resolved (Contractor)' },
      escalated: { bg: 'bg-red/10', text: 'text-red', label: 'Escalated' },
    }
    const c = config[status] || { bg: 'bg-muted/10', text: 'text-muted', label: status }
    return (
      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold ${c.bg} ${c.text} border border-current/20`}>
        {c.label}
      </span>
    )
  }

  const totalPages = Math.ceil(total / limit)

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header */}
      <div className="border-b border-border/50 pb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-8 h-8 rounded-full bg-red/10 flex items-center justify-center">
            <Shield className="w-4 h-4 text-red" />
          </div>
          <span className="text-xs font-mono font-semibold text-red uppercase tracking-widest">Admin Panel</span>
        </div>
        <h1 className="font-syne font-bold text-3xl text-text">Dispute Management</h1>
        <p className="text-muted text-sm mt-1">Review and resolve disputes between builders and contractors.</p>
      </div>

      {/* Filters */}
      <div className="flex gap-4">
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
          className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="under_review">Under Review</option>
          <option value="resolved_builder">Resolved (Builder)</option>
          <option value="resolved_contractor">Resolved (Contractor)</option>
          <option value="escalated">Escalated</option>
        </select>
      </div>

      <p className="text-xs text-muted font-mono">{total} disputes found</p>

      {/* Disputes Table */}
      <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          </div>
        ) : disputes.length === 0 ? (
          <div className="text-center py-20">
            <Gavel className="w-10 h-10 text-muted/30 mx-auto mb-3" />
            <p className="text-muted text-sm">No disputes found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                  <th className="px-6 py-4 font-medium border-b border-border/50">Project</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Raised By</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Description</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Date</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {disputes.map((d) => (
                  <tr key={d.id} className="dispute-row hover:bg-card/50 transition-colors group">
                    <td className="px-6 py-4">
                      <p className="font-syne font-semibold text-text group-hover:text-primary transition-colors">
                        {d.project?.title || 'Unknown Project'}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-text/80">{d.raised_by_user?.full_name || '—'}</p>
                      <p className="text-xs text-muted capitalize">{d.raised_by_user?.role || ''}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-muted max-w-xs truncate">{d.description}</p>
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(d.status)}
                    </td>
                    <td className="px-6 py-4 text-xs text-muted font-mono">
                      {d.created_at ? new Date(d.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {['open', 'under_review', 'escalated'].includes(d.status) ? (
                        <button
                          onClick={() => { setSelectedDispute(d); setResolveModalOpen(true) }}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:text-bg hover:bg-primary px-3 py-1.5 rounded-lg border border-primary/30 transition-all"
                        >
                          <Gavel className="w-3.5 h-3.5" /> Resolve
                        </button>
                      ) : (
                        <span className="text-xs text-green flex items-center gap-1 justify-end">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center gap-2 pt-2">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-9 h-9 rounded-lg text-xs font-bold transition-colors ${
                page === p
                  ? 'bg-primary text-bg'
                  : 'bg-card text-muted border border-border/50 hover:text-text'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* Resolve Modal */}
      {resolveModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) setResolveModalOpen(false) }}
        >
          <div className="bg-surface border border-border/60 rounded-2xl p-6 w-full max-w-lg shadow-2xl mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-syne font-bold text-xl text-text">Resolve Dispute</h3>
              <button
                onClick={() => setResolveModalOpen(false)}
                className="w-8 h-8 rounded-full bg-card flex items-center justify-center text-muted hover:text-text transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs text-muted font-mono uppercase tracking-wider mb-1">Project</p>
                <p className="text-sm text-text font-semibold">{selectedDispute?.project?.title}</p>
              </div>

              <div>
                <p className="text-xs text-muted font-mono uppercase tracking-wider mb-1">Raised By</p>
                <p className="text-sm text-text">{selectedDispute?.raised_by_user?.full_name} ({selectedDispute?.raised_by_user?.role})</p>
              </div>

              <div>
                <p className="text-xs text-muted font-mono uppercase tracking-wider mb-1">Description</p>
                <p className="text-sm text-muted">{selectedDispute?.description}</p>
              </div>

              <div>
                <label className="text-xs text-muted font-mono uppercase tracking-wider mb-2 block">Resolve in favour of</label>
                <div className="flex gap-3">
                  <button
                    onClick={() => setResolution('resolved_builder')}
                    className={`flex-1 py-3 rounded-xl text-sm font-bold transition-colors border ${
                      resolution === 'resolved_builder'
                        ? 'bg-primary/10 text-primary border-primary/30'
                        : 'bg-card text-muted border-border/50 hover:text-text'
                    }`}
                  >
                    🏗️ Builder
                  </button>
                  <button
                    onClick={() => setResolution('resolved_contractor')}
                    className={`flex-1 py-3 rounded-xl text-sm font-bold transition-colors border ${
                      resolution === 'resolved_contractor'
                        ? 'bg-green/10 text-green border-green/30'
                        : 'bg-card text-muted border-border/50 hover:text-text'
                    }`}
                  >
                    👷 Contractor
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-muted font-mono uppercase tracking-wider mb-2 block">Admin Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Add resolution notes..."
                  className="w-full px-4 py-3 rounded-xl bg-card border border-border/50 text-text text-sm placeholder:text-muted/60 focus:outline-none focus:border-primary/50 transition-colors resize-none"
                />
              </div>
            </div>

            <div className="flex gap-3 justify-end mt-6">
              <button
                onClick={() => setResolveModalOpen(false)}
                disabled={actionLoading}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-muted hover:text-text bg-card border border-border/50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleResolve}
                disabled={actionLoading}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold bg-primary text-bg hover:bg-primary-dark transition-colors ${
                  actionLoading ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              >
                {actionLoading ? 'Resolving...' : 'Resolve Dispute'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
