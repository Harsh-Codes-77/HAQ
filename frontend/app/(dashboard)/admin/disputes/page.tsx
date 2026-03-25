'use client'

import { useRef, useState, useEffect, useCallback } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Shield, Gavel, CheckCircle2, AlertTriangle, Eye, ArrowUpRight } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AdminGuard } from '@/components/ui/AdminGuard'

interface Dispute {
  id: string
  description: string
  status: string
  priority: 'high' | 'medium' | 'low'
  resolution_notes: string | null
  evidence_urls: string[] | null
  created_at: string
  resolved_at: string | null
  project: { id: string; title: string } | null
  raised_by_user: { id: string; full_name: string; email: string; role: string } | null
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function AdminDisputesPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()

  const [disputes, setDisputes] = useState<Dispute[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [page, setPage] = useState(1)
  const limit = 15

  const fetchDisputes = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const res = USE_DUMMY_DATA
        ? { data: { message: 'stub' } }
        : await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/disputes`, {
            headers: { Authorization: `Bearer ${user.id}` },
            params: { status: statusFilter, page, limit }
          })
      
      if (res.data.message === 'stub') {
        const dummy: Dispute[] = [
          {
             id: 'disp_1a', description: 'Builder stopped communication after milestone 2', status: 'escalated', priority: 'high',
             resolution_notes: null, evidence_urls: [], created_at: new Date(Date.now()-86400000).toISOString(), resolved_at: null,
             project: { id: 'proj_1', title: 'Luxury Villa' }, raised_by_user: { id: 'user_c', full_name: 'BuildIt Co', email: '', role: 'contractor' }
          },
          {
             id: 'disp_2b', description: 'Poor quality materials used', status: 'open', priority: 'medium',
             resolution_notes: null, evidence_urls: [], created_at: new Date(Date.now()-172800000).toISOString(), resolved_at: null,
             project: { id: 'proj_2', title: 'Sector 15 Office' }, raised_by_user: { id: 'user_b', full_name: 'Rahul Sharma', email: '', role: 'builder' }
          }
        ]
        setDisputes(dummy)
        setTotal(2)
      } else {
        setDisputes(res.data.disputes || [])
        setTotal(res.data.total || 0)
      }
    } catch (err) {
      toast.error('Failed to load disputes')
    } finally {
      setLoading(false)
    }
  }, [user?.id, statusFilter, page])

  useEffect(() => { fetchDisputes() }, [fetchDisputes])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.dispute-row', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out'
    })
  }, { scope: containerRef, dependencies: [loading, disputes] })

  const getStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; text: string; label: string }> = {
      open: { bg: 'bg-orange-500/10', text: 'text-orange-500', label: 'Open' },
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

  const getPriorityBadge = (priority: string) => {
    if (priority === 'high') return <span className="inline-flex items-center gap-1 text-xs font-bold text-red bg-red/10 px-2 py-0.5 rounded border border-red/20"><AlertTriangle className="w-3 h-3"/> High</span>
    if (priority === 'medium') return <span className="inline-flex items-center gap-1 text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20">Médium</span>
    return <span className="inline-flex items-center gap-1 text-xs font-bold text-muted bg-card px-2 py-0.5 rounded border border-border/50">Low</span>
  }

  const totalPages = Math.ceil(total / limit)
  const displayDisputes = priorityFilter === 'all' ? disputes : disputes.filter(d => d.priority === priorityFilter || (d.priority === undefined && priorityFilter==='low'))

  return (
    <AdminGuard allowedRoles={['super_admin', 'dispute_admin']}>
      <div ref={containerRef} className="space-y-6">
        {/* Header */}
        <div className="border-b border-border/50 pb-6">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-8 h-8 rounded-full bg-red/10 flex items-center justify-center">
              <Gavel className="w-4 h-4 text-red" />
            </div>
            <span className="text-xs font-mono font-semibold text-red uppercase tracking-widest">Resolution Center</span>
          </div>
          <h1 className="font-syne font-bold text-3xl text-text">Dispute Management</h1>
          <p className="text-muted text-sm mt-1">Review evidence, audit trails, and resolve cross-party conflicts.</p>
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
            <option value="escalated">Escalated</option>
            <option value="resolved_builder">Resolved (Builder)</option>
            <option value="resolved_contractor">Resolved (Contractor)</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => { setPriorityFilter(e.target.value); setPage(1) }}
            className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer"
          >
            <option value="all">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>
        </div>

        <p className="text-xs text-muted font-mono">{total} disputes matching filters</p>

        {/* Disputes Table */}
        <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          ) : displayDisputes.length === 0 ? (
            <div className="text-center py-20">
              <Shield className="w-10 h-10 text-muted/30 mx-auto mb-3" />
              <p className="text-muted text-sm">No disputes found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                    <th className="px-6 py-4 font-medium border-b border-border/50">Priority</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Project</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Issue Summary</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Age</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {displayDisputes.map((d) => (
                    <tr key={d.id} className="dispute-row hover:bg-card/50 transition-colors group">
                      <td className="px-6 py-4">{getPriorityBadge(d.priority || 'low')}</td>
                      <td className="px-6 py-4">
                        <Link href={`/admin/projects/${d.project?.id}`} className="font-syne font-semibold text-text group-hover:text-primary transition-colors flex items-center gap-1">
                          {d.project?.title || 'Unknown Project'} <ArrowUpRight className="w-3 h-3 text-muted group-hover:text-primary transition-colors"/>
                        </Link>
                        <p className="text-xs text-muted mt-0.5">By: {d.raised_by_user?.full_name}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-text max-w-xs line-clamp-2">{d.description}</p>
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(d.status)}
                      </td>
                      <td className="px-6 py-4 text-xs text-muted font-mono">
                         {Math.floor((Date.now() - new Date(d.created_at).getTime())/(1000*60*60*24))} days
                      </td>
                      <td className="px-6 py-4 text-right">
                        {['open', 'under_review', 'escalated'].includes(d.status) ? (
                          <Link
                            href={`/admin/disputes/${d.id}`}
                            className="inline-flex items-center gap-1.5 text-xs font-bold bg-primary text-bg hover:bg-primary/90 px-4 py-2 rounded-xl border border-primary/30 transition-all shadow-sm"
                          >
                            <Eye className="w-3.5 h-3.5" /> View Evidence
                          </Link>
                        ) : (
                          <Link
                            href={`/admin/disputes/${d.id}`}
                            className="inline-flex items-center gap-1 text-xs text-green hover:underline justify-end"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Resolution Log
                          </Link>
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
                  page === p ? 'bg-primary text-bg' : 'bg-card text-muted border border-border/50 hover:text-text'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
    </AdminGuard>
  )
}
