'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Check, Eye, FileCheck, Search, Shield, X } from 'lucide-react'
import { gsap, useGSAP } from '@/lib/gsap'
import { AdminGuard } from '@/components/ui/AdminGuard'

type KycStatus = 'pending' | 'verified' | 'rejected'
type KycType = 'all' | 'aadhaar' | 'pan' | 'gst' | 'bank' | 'bocw' | 'insurance'

type KycDocument = {
  id: string
  user_id: string
  document_type: string
  file_url: string
  status: KycStatus
  rejection_reason: string | null
  created_at: string
  verified_at: string | null
  user?: {
    id: string
    full_name: string
    role: string
    email: string
  } | null
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export default function AdminKycPage() {
  const { user } = useUser()
  const containerRef = useRef<HTMLDivElement>(null)

  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'all' | KycStatus>('pending')
  const [typeFilter, setTypeFilter] = useState<KycType>('all')
  const [search, setSearch] = useState('')
  const [documents, setDocuments] = useState<KycDocument[]>([])

  const [selectedDoc, setSelectedDoc] = useState<KycDocument | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const fetchDocs = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)

    try {
      const res = await axios.get<{ documents: KycDocument[] }>(`${API_BASE}/admin/kyc`, {
        headers: authHeaders(user.id),
        params: {
          status: statusFilter,
          type: typeFilter,
          page: 1,
          limit: 100,
        },
      })
      setDocuments(res.data.documents || [])
    } catch (err) {
      console.error('Failed to fetch KYC documents:', err)
      toast.error('Failed to load KYC queue')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, typeFilter, user?.id])

  useEffect(() => {
    fetchDocs()
  }, [fetchDocs])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.kyc-row', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, stagger: 0.05, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, documents] })

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return documents

    return documents.filter((doc) => {
      const userName = String(doc.user?.full_name || '').toLowerCase()
      const userEmail = String(doc.user?.email || '').toLowerCase()
      const docType = String(doc.document_type || '').toLowerCase()
      return userName.includes(needle) || userEmail.includes(needle) || docType.includes(needle)
    })
  }, [documents, search])

  const pendingCount = documents.filter((doc) => doc.status === 'pending').length

  const openDoc = (doc: KycDocument) => {
    setSelectedDoc(doc)
    setRejectionReason('')
  }

  const closeDoc = () => {
    setSelectedDoc(null)
    setRejectionReason('')
  }

  const verifyDoc = async () => {
    if (!selectedDoc || !user?.id) return
    setActionLoading(true)
    try {
      await axios.put(`${API_BASE}/admin/kyc/${selectedDoc.id}/verify`, {}, { headers: authHeaders(user.id) })
      toast.success('Document verified')
      closeDoc()
      fetchDocs()
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? String(err.response?.data?.error || 'Failed to verify document')
        : 'Failed to verify document'
      toast.error(message)
    } finally {
      setActionLoading(false)
    }
  }

  const rejectDoc = async () => {
    if (!selectedDoc || !user?.id) return
    if (!rejectionReason.trim()) {
      toast.error('Rejection reason is required')
      return
    }

    setActionLoading(true)
    try {
      await axios.put(
        `${API_BASE}/admin/kyc/${selectedDoc.id}/reject`,
        { reason: rejectionReason.trim() },
        { headers: authHeaders(user.id) },
      )
      toast.success('Document rejected')
      closeDoc()
      fetchDocs()
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? String(err.response?.data?.error || 'Failed to reject document')
        : 'Failed to reject document'
      toast.error(message)
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <AdminGuard allowedRoles={['super_admin', 'kyc_reviewer']}>
      <div ref={containerRef} className="space-y-6">
        <div className="border-b border-border/50 pb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-orange-500/10 flex items-center justify-center">
                <Shield className="w-4 h-4 text-orange-500" />
              </div>
              <span className="text-xs font-mono font-semibold text-orange-500 uppercase tracking-widest">Compliance</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">KYC Verification Queue</h1>
            <p className="text-muted text-sm mt-1">Document-level review for Aadhaar, PAN, GST and supporting files.</p>
          </div>
          <div className="bg-surface border border-border/50 rounded-xl px-4 py-2 flex items-center gap-3 shadow-sm">
            <span className="text-xs text-muted font-mono uppercase">Pending Documents</span>
            <span className="text-xl font-bold font-syne text-orange-500">{pendingCount}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by user name, email or document type..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm placeholder:text-muted/60"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | KycStatus)}
              className="flex-1 px-3 py-2.5 rounded-xl bg-card border border-border/50 text-sm text-text"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as KycType)}
              className="flex-1 px-3 py-2.5 rounded-xl bg-card border border-border/50 text-sm text-text"
            >
              <option value="all">All Types</option>
              <option value="aadhaar">Aadhaar</option>
              <option value="pan">PAN</option>
              <option value="gst">GST</option>
              <option value="bank">Bank</option>
              <option value="bocw">BOCW</option>
              <option value="insurance">Insurance</option>
            </select>
          </div>
        </div>

        <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <FileCheck className="w-12 h-12 text-border mx-auto mb-4" />
              <p className="font-syne font-semibold text-lg text-text">No KYC documents found</p>
              <p className="text-muted text-sm mt-1">Try changing your filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                    <th className="px-6 py-4 border-b border-border/50">User</th>
                    <th className="px-6 py-4 border-b border-border/50">Document</th>
                    <th className="px-6 py-4 border-b border-border/50">Submitted</th>
                    <th className="px-6 py-4 border-b border-border/50">Status</th>
                    <th className="px-6 py-4 border-b border-border/50 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filtered.map((doc) => (
                    <tr key={doc.id} className="kyc-row hover:bg-card/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-syne font-semibold text-text">{doc.user?.full_name || 'Unknown User'}</p>
                        <p className="text-xs text-muted mt-1">{doc.user?.email || doc.user_id}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold capitalize bg-card border border-border/60 text-text">
                          {String(doc.document_type || 'document')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-muted">
                        {new Date(doc.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          doc.status === 'verified'
                            ? 'bg-green/10 text-green border-green/20'
                            : doc.status === 'rejected'
                              ? 'bg-red/10 text-red border-red/20'
                              : 'bg-orange-500/10 text-orange-500 border-orange-500/20'
                        }`}>
                          {doc.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => openDoc(doc)}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary text-bg text-xs font-bold hover:bg-primary/90"
                        >
                          <Eye className="w-3.5 h-3.5" /> Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedDoc && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-5xl h-[86vh] bg-surface border border-border/60 rounded-2xl overflow-hidden flex flex-col lg:flex-row">
              <div className="lg:w-2/3 border-r border-border/50 bg-black/40 flex items-center justify-center p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedDoc.file_url}
                  alt={selectedDoc.document_type}
                  className="max-h-full max-w-full rounded-xl border border-border/50 object-contain"
                />
              </div>

              <div className="lg:w-1/3 flex flex-col">
                <div className="p-5 border-b border-border/50 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-syne text-lg font-bold text-text">Review Document</h3>
                    <p className="text-xs text-muted mt-1 capitalize">{selectedDoc.document_type} • {selectedDoc.user?.full_name || selectedDoc.user_id}</p>
                  </div>
                  <button onClick={closeDoc} className="text-muted hover:text-text">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-3 flex-1 overflow-y-auto">
                  <p className="text-xs text-muted">Submitted: {new Date(selectedDoc.created_at).toLocaleString('en-IN')}</p>
                  <a href={selectedDoc.file_url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline break-all">
                    Open Original Document
                  </a>

                  <textarea
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Rejection reason (required to reject)"
                    className="w-full h-28 px-3 py-2 rounded-xl bg-card border border-border/50 text-sm text-text resize-none"
                  />
                </div>

                <div className="p-5 border-t border-border/50 space-y-2 bg-card/30">
                  <button
                    onClick={verifyDoc}
                    disabled={actionLoading}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-green text-bg font-bold text-sm disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" /> Verify Document
                  </button>
                  <button
                    onClick={rejectDoc}
                    disabled={actionLoading || !rejectionReason.trim()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-red/10 border border-red/20 text-red font-bold text-sm disabled:opacity-60"
                  >
                    <X className="w-4 h-4" /> Reject Document
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminGuard>
  )
}
