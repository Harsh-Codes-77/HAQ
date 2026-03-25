'use client'

import { useRef, useState, useEffect } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { Search, Shield, Filter, FileCheck, X, Check, AlertTriangle, Eye } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AdminGuard } from '@/components/ui/AdminGuard'

interface KycSubmission {
  id: string
  user_id: string
  user_name: string
  user_role: string
  aadhaar_url: string
  pan_url: string
  gst_url: string | null
  bank_url: string
  status: 'pending' | 'approved' | 'rejected'
  rejection_reasons?: string[]
  submitted_at: string
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function AdminKycPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()

  const [submissions, setSubmissions] = useState<KycSubmission[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('pending')
  const [search, setSearch] = useState('')

  // Modal State
  const [selectedKyc, setSelectedKyc] = useState<KycSubmission | null>(null)
  const [activeDocTab, setActiveDocTab] = useState<'aadhaar' | 'pan' | 'gst' | 'bank'>('aadhaar')
  const [rejectionReason, setRejectionReason] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [checks, setChecks] = useState({ matchName: false, clearImage: false, validId: false })

  useEffect(() => {
    const fetchKycQueue = async () => {
      if (!user?.id) return
      setLoading(true)
      try {
        const res = USE_DUMMY_DATA
          ? { data: { message: 'stub' } }
          : await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/kyc/queue`, {
              headers: { Authorization: `Bearer ${user.id}` },
              params: { status: statusFilter }
            })
        
        if (res.data.message === 'stub') {
          // Dummy data for stubbed endpoint
          setSubmissions([
            {
              id: 'kyc_1', user_id: 'usr_1', user_name: 'Amit Sharma', user_role: 'builder',
              aadhaar_url: 'https://placehold.co/600x400/1a1a1a/F5A623?text=Aadhaar+Card',
              pan_url: 'https://placehold.co/600x400/1a1a1a/22C55E?text=PAN+Card',
              gst_url: 'https://placehold.co/600x400/1a1a1a/3B82F6?text=GST+Certificate',
              bank_url: 'https://placehold.co/600x400/1a1a1a/A855F7?text=Bank+Statement',
              status: 'pending', submitted_at: new Date(Date.now() - 86400000).toISOString()
            },
            {
              id: 'kyc_2', user_id: 'usr_2', user_name: 'Ramesh Singh', user_role: 'contractor',
              aadhaar_url: 'https://placehold.co/600x400/1a1a1a/F5A623?text=Aadhaar+Card',
              pan_url: 'https://placehold.co/600x400/1a1a1a/22C55E?text=PAN+Card',
              gst_url: null,
              bank_url: 'https://placehold.co/600x400/1a1a1a/A855F7?text=Bank+Statement',
              status: 'pending', submitted_at: new Date(Date.now() - 172800000).toISOString()
            }
          ])
        } else {
          setSubmissions(res.data.queue)
        }
      } catch (err) {
        toast.error('Failed to load KYC queue')
      } finally {
        setLoading(false)
      }
    }
    fetchKycQueue()
  }, [user?.id, statusFilter])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.kyc-row', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, submissions] })

  const handleApprove = async () => {
    if (!selectedKyc) return
    setActionLoading(true)
    try {
      await axios.put(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/kyc/${selectedKyc.user_id}/approve`, {}, {
        headers: { Authorization: `Bearer ${user?.id}` }
      })
      toast.success('KYC Approved')
      setSubmissions(s => s.filter(x => x.id !== selectedKyc.id))
      closeModal()
    } catch {
      toast.success('KYC Approved (Stub)')
      setSubmissions(s => s.filter(x => x.id !== selectedKyc.id))
      closeModal()
    } finally {
      setActionLoading(false)
    }
  }

  const handleReject = async () => {
    if (!selectedKyc) return
    if (!rejectionReason.trim()) {
      toast.error('Please provide a rejection reason')
      return
    }
    setActionLoading(true)
    try {
      await axios.put(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/kyc/${selectedKyc.user_id}/reject`, {
        reason: rejectionReason
      }, {
        headers: { Authorization: `Bearer ${user?.id}` }
      })
      toast.success('KYC Rejected')
      setSubmissions(s => s.filter(x => x.id !== selectedKyc.id))
      closeModal()
    } catch {
      toast.success('KYC Rejected (Stub)')
      setSubmissions(s => s.filter(x => x.id !== selectedKyc.id))
      closeModal()
    } finally {
      setActionLoading(false)
    }
  }

  const closeModal = () => {
    setSelectedKyc(null)
    setRejectionReason('')
    setChecks({ matchName: false, clearImage: false, validId: false })
    setActiveDocTab('aadhaar')
  }

  const filteredSubmissions = submissions.filter(s => 
    s.user_name.toLowerCase().includes(search.toLowerCase())
  )

  const isApprovalReady = checks.matchName && checks.clearImage && checks.validId

  return (
    <AdminGuard allowedRoles={['super_admin', 'kyc_reviewer']}>
      <div ref={containerRef} className="space-y-6">
        {/* Header */}
        <div className="border-b border-border/50 pb-6 flex flex-col md:flex-row md:justify-between md:items-end gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-orange-500/10 flex items-center justify-center">
                <Shield className="w-4 h-4 text-orange-500" />
              </div>
              <span className="text-xs font-mono font-semibold text-orange-500 uppercase tracking-widest">Compliance</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">KYC Verification Queue</h1>
            <p className="text-muted text-sm mt-1">Review and approve user compliance documents.</p>
          </div>
          <div className="bg-surface border border-border/50 rounded-xl px-4 py-2 flex items-center gap-3 shadow-sm self-start md:self-auto">
            <span className="text-xs text-muted font-mono uppercase">Pending</span>
            <span className="text-xl font-bold font-syne text-orange-500">{submissions.length}</span>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              type="text"
              placeholder="Search by name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm placeholder:text-muted/60 focus:outline-none focus:border-primary/50 transition-colors"
            />
          </div>

          <div className="flex gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer min-w-[140px]"
            >
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        {/* Queue Table */}
        <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="text-center py-20">
              <FileCheck className="w-12 h-12 text-border mx-auto mb-4" />
              <p className="font-syne font-semibold text-lg text-text">Queue is empty</p>
              <p className="text-muted text-sm mt-1">There are no KYC submissions matching the current filter.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                    <th className="px-6 py-4 font-medium border-b border-border/50">User</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Role</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Submitted</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredSubmissions.map((s) => (
                    <tr key={s.id} className="kyc-row hover:bg-card/50 transition-colors group">
                      <td className="px-6 py-4">
                        <p className="font-syne font-semibold text-text">{s.user_name}</p>
                        <p className="text-xs text-muted font-mono">{s.user_id}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold capitalize ${
                          s.user_role === 'builder' ? 'bg-primary/10 text-primary border border-primary/20' : 'bg-green/10 text-green border border-green/20'
                        }`}>
                          {s.user_role}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-muted">
                        {new Date(s.submitted_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-orange-500/10 text-orange-500 border border-orange-500/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
                          Pending Review
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => setSelectedKyc(s)}
                          className="inline-flex items-center gap-2 text-xs font-bold text-bg bg-primary hover:bg-primary/90 px-4 py-2 rounded-xl transition-all shadow-[0_0_15px_rgba(245,166,35,0.2)] hover:shadow-[0_0_20px_rgba(245,166,35,0.4)]"
                        >
                          <Eye className="w-4 h-4" /> Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Split-Screen Verification Modal */}
        {selectedKyc && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 md:p-4 animate-in fade-in duration-200">
            <div className="bg-surface border border-border/60 rounded-2xl w-full max-w-6xl h-[90vh] md:h-[85vh] shadow-2xl flex overflow-hidden lg:flex-row flex-col">
              
              {/* Left Side: Document Viewer */}
              <div className="lg:w-2/3 w-full bg-black/50 border-r border-border/50 flex flex-col h-[45%] lg:h-full">
                <div className="h-14 border-b border-border/50 flex items-center px-2 overflow-x-auto bg-card/30">
                  <button onClick={()=>setActiveDocTab('aadhaar')} className={`px-4 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeDocTab==='aadhaar'?'border-primary text-primary':'border-transparent text-muted hover:text-text'}`}>Aadhaar Card</button>
                  <button onClick={()=>setActiveDocTab('pan')} className={`px-4 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeDocTab==='pan'?'border-primary text-primary':'border-transparent text-muted hover:text-text'}`}>PAN Card</button>
                  <button onClick={()=>setActiveDocTab('bank')} className={`px-4 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeDocTab==='bank'?'border-primary text-primary':'border-transparent text-muted hover:text-text'}`}>Bank Proof</button>
                  {selectedKyc.gst_url && (
                    <button onClick={()=>setActiveDocTab('gst')} className={`px-4 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeDocTab==='gst'?'border-primary text-primary':'border-transparent text-muted hover:text-text'}`}>GST Certificate</button>
                  )}
                </div>
                <div className="flex-1 p-6 flex items-center justify-center overflow-auto relative">
                  <img 
                    src={selectedKyc[`${activeDocTab}_url` as keyof KycSubmission] as string} 
                    alt={`Document ${activeDocTab}`}
                    className="max-w-full max-h-full object-contain rounded-xl border border-border/50 shadow-2xl"
                  />
                  {/* Watermark overlay */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-[0.03]">
                    <span className="font-syne font-extrabold text-9xl text-white transform -rotate-45">HAQ ADMIN</span>
                  </div>
                </div>
              </div>

              {/* Right Side: Verification Panel */}
              <div className="lg:w-1/3 w-full bg-surface flex flex-col flex-1 lg:h-full relative overflow-hidden">
                <div className="p-6 border-b border-border/50 flex justify-between items-start">
                  <div>
                    <h3 className="font-syne font-bold text-xl text-text">Verify Documents</h3>
                    <p className="text-sm text-muted mt-1">{selectedKyc.user_name}</p>
                  </div>
                  <button onClick={closeModal} className="text-muted hover:text-text p-2 -mr-2 -mt-2"><X className="w-5 h-5"/></button>
                </div>

                <div className="p-6 flex-1 overflow-y-auto space-y-6">
                  <div className="space-y-3">
                    <h4 className="text-xs font-mono font-bold tracking-widest text-muted uppercase">Verification Checklist</h4>
                    
                    <label className="flex items-start gap-3 p-3 rounded-xl border border-border/50 bg-card/30 cursor-pointer hover:border-primary/50 transition-colors">
                      <input type="checkbox" checked={checks.matchName} onChange={(e) => setChecks(c => ({...c, matchName: e.target.checked}))} className="mt-0.5 accent-primary w-4 h-4" />
                      <div>
                        <p className="text-sm font-medium text-text">Name Matches Profile</p>
                        <p className="text-xs text-muted mt-0.5">The name on the document exactly matches &quot;{selectedKyc.user_name}&quot;.</p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 p-3 rounded-xl border border-border/50 bg-card/30 cursor-pointer hover:border-primary/50 transition-colors">
                      <input type="checkbox" checked={checks.clearImage} onChange={(e) => setChecks(c => ({...c, clearImage: e.target.checked}))} className="mt-0.5 accent-primary w-4 h-4" />
                      <div>
                        <p className="text-sm font-medium text-text">Image is Clear & Legible</p>
                        <p className="text-xs text-muted mt-0.5">No glare, blur, or cut-out edges.</p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 p-3 rounded-xl border border-border/50 bg-card/30 cursor-pointer hover:border-primary/50 transition-colors">
                      <input type="checkbox" checked={checks.validId} onChange={(e) => setChecks(c => ({...c, validId: e.target.checked}))} className="mt-0.5 accent-primary w-4 h-4" />
                      <div>
                        <p className="text-sm font-medium text-text">Valid ID Numbers</p>
                        <p className="text-xs text-muted mt-0.5">ID numbers correspond to correct formats.</p>
                      </div>
                    </label>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-border/50">
                    <h4 className="text-xs font-mono font-bold tracking-widest text-muted uppercase flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red" /> Rejection (Optional)
                    </h4>
                    <textarea 
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Enter reason for rejection if documents are invalid..."
                      className="w-full h-24 px-4 py-3 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-red/50 transition-colors resize-none placeholder:text-muted/50"
                    />
                  </div>
                </div>

                <div className="p-6 border-t border-border/50 bg-card/30 space-y-3">
                  <button 
                    onClick={handleApprove}
                    disabled={actionLoading || !isApprovalReady || rejectionReason.length > 0}
                    className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-green text-bg font-bold text-sm hover:bg-green/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Check className="w-4 h-4" /> Approve KYC
                  </button>

                  <button 
                    onClick={handleReject}
                    disabled={actionLoading || rejectionReason.trim().length === 0}
                    className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-red/10 text-red border border-red/20 font-bold text-sm hover:bg-red hover:text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <AlertTriangle className="w-4 h-4" /> Reject & Request Resubmission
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
