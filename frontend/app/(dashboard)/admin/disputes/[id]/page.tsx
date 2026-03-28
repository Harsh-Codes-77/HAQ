'use client'

import { useRef, useState, useEffect, use } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { 
  ArrowLeft, ArrowRightLeft, Shield, CheckCircle2, AlertTriangle, 
  MessageSquare, Paperclip, Gavel, FolderKanban
} from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AdminActionModal } from '@/components/ui/AdminActionModal'
import LongText from '@/components/ui/LongText'

const RESOLUTION_NOTES_MAX_LENGTH = 3000

interface DisputeDetail {
  id: string
  description: string
  status: string
  priority: string
  resolution_notes: string | null
  evidence_urls: string[] | null
  created_at: string
  resolved_at: string | null
  resolution_amount: number | null
  resolution_winner: 'builder' | 'contractor' | null
  project: {
    id: string
    title: string
    total_amount: number
    escrow_amount: number
    builder?: { full_name?: string | null } | null
    contractor?: { full_name?: string | null } | null
  } | null
  raised_by_user: { id: string; full_name: string; email: string; role: string } | null
  against_user: { id: string; full_name: string; email: string; role: string } | null
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function DisputeResolutionPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const disputeId = resolvedParams.id
  
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  const router = useRouter()
  
  const [dispute, setDispute] = useState<DisputeDetail | null>(null)
  const [loading, setLoading] = useState(true)
  
  // Resolution State
  const [winner, setWinner] = useState<'builder' | 'contractor' | null>(null)
  const [notes, setNotes] = useState('')
  const [refundAmount, setRefundAmount] = useState<string>('')
  
  const [modalOpen, setModalOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    const fetchDispute = async () => {
      if (!user?.id) return
      try {
        const res = USE_DUMMY_DATA
          ? { data: { message: 'stub' } }
          : await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/disputes/${disputeId}/full`, {
              headers: { Authorization: `Bearer ${user.id}` }
            })
        
        if (res.data.message === 'stub') {
          // Dummy data
          setDispute({
            id: disputeId,
            description: 'The contractor stopped communicating after receiving the second milestone payment and the work quality of the foundation is subpar documented clearly in the photos.',
            status: 'escalated',
            priority: 'high',
            resolution_notes: null,
            evidence_urls: [
              'https://placehold.co/600x400/1a1a1a/F5A623?text=Evidence+A',
              'https://placehold.co/600x400/1a1a1a/22C55E?text=Evidence+B'
            ],
            created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
            resolved_at: null,
            resolution_amount: null,
            resolution_winner: null,
            project: { id: 'proj_1', title: 'Luxury Villa Construction', total_amount: 12000000, escrow_amount: 4000000 },
            raised_by_user: { id: 'usr_b', full_name: 'Rahul Sharma', email: 'rahul@example.com', role: 'builder' },
            against_user: { id: 'usr_c', full_name: 'BuildIt Co.', email: 'admin@buildit.in', role: 'contractor' }
          })
        } else {
          setDispute(res.data.dispute)
        }
      } catch (err) {
        toast.error('Failed to load dispute details')
      } finally {
        setLoading(false)
      }
    }
    fetchDispute()
  }, [user?.id, disputeId])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.panel', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.1, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading] })

  const handleResolve = async () => {
    if (!winner) return toast.error('Please select an adjudication outcome')
    if (!notes.trim()) return toast.error('Resolution notes are required')

    setActionLoading(true)
    try {
      await new Promise(r => setTimeout(r, 1000)) // stub delay
      toast.success('Dispute resolved successfully')
      if (dispute) {
        setDispute({ ...dispute, status: `resolved_${winner}`, resolution_winner: winner, resolution_notes: notes, resolved_at: new Date().toISOString() })
      }
      setModalOpen(false)
    } catch (err) {
      toast.error('Resolution failed')
    } finally {
      setActionLoading(false)
    }
  }

  const formatAmount = (val: number) => `₹${val.toLocaleString('en-IN')}`

  if (loading || !dispute) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  const isResolved = dispute.status.startsWith('resolved')

  return (
    <div ref={containerRef} className="max-w-7xl mx-auto space-y-6">
      <Link href="/admin/disputes" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary transition-colors font-medium">
        <ArrowLeft className="w-4 h-4" /> Back to Disputes
      </Link>

      {/* Header */}
      <div className="panel bg-surface border border-border/60 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="font-syne font-bold text-2xl text-text">Dispute on: {dispute.project?.title}</h1>
            <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold uppercase tracking-wider ${
              dispute.priority === 'high' ? 'bg-red/10 text-red border border-red/20' : 
              dispute.priority === 'medium' ? 'bg-primary/10 text-primary border border-primary/20' : 
              'bg-card text-muted border border-border/50'
            }`}>
              {dispute.priority} Priority
            </span>
            {isResolved && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-green/10 text-green border border-green/20 uppercase tracking-wider">
                <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 text-xs text-muted font-mono">
            <span>ID: {dispute.id}</span>
            <div className="w-1 h-1 rounded-full bg-border" />
            <span>Opened: {new Date(dispute.created_at).toLocaleDateString()}</span>
          </div>
        </div>
        <div className="bg-card/50 rounded-xl px-5 py-3 border border-border/50 text-right">
             <p className="text-xs text-muted uppercase tracking-widest font-mono mb-1">Escrow at Stake</p>
             <p className="text-xl font-syne font-bold text-primary">{formatAmount(dispute.project?.escrow_amount || 0)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Panel: Context & Evidence (span 2) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="panel bg-surface border border-border/60 rounded-2xl p-6 flex items-center justify-between">
            <div className="flex bg-card rounded-xl p-3 border border-border/50 flex-1 justify-between items-center text-sm mr-4">
              <div className="text-center flex-1">
                <p className="font-syne font-bold text-text mb-0.5">{dispute.project?.builder?.full_name || dispute.raised_by_user?.full_name}</p>
                <p className="text-xs text-muted font-mono uppercase">Builder</p>
              </div>
              <ArrowRightLeft className="w-5 h-5 text-muted mx-4" />
              <div className="text-center flex-1">
                <p className="font-syne font-bold text-text mb-0.5">{dispute.project?.contractor?.full_name || dispute.against_user?.full_name}</p>
                <p className="text-xs text-muted font-mono uppercase">Contractor</p>
              </div>
            </div>
            
            <Link href={`/admin/projects/${dispute.project?.id}`} className="inline-flex items-center gap-2 text-xs font-bold text-bg bg-primary hover:bg-primary/90 px-4 py-3 rounded-xl transition-all shadow-sm shrink-0">
               <FolderKanban className="w-4 h-4" /> View Project details
            </Link>
          </div>

          <div className="panel bg-surface border border-border/60 rounded-2xl overflow-hidden flex flex-col">
            <div className="border-b border-border/50 p-4 bg-card/30 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-primary" />
              <h3 className="font-syne font-bold text-sm text-text uppercase tracking-widest">Dispute Claim</h3>
            </div>
            <div className="p-6">
              <div className="bg-card rounded-2xl p-5 border border-border/50 relative">
                 <p className="text-xs font-bold text-muted uppercase tracking-wider mb-2">Raised by {dispute.raised_by_user?.role}: {dispute.raised_by_user?.full_name}</p>
                  <LongText text={dispute.description} collapsedChars={420} className="text-sm leading-relaxed text-text/90" />
              </div>
            </div>

            <div className="border-t border-b border-border/50 p-4 bg-card/30 flex items-center gap-2">
              <Paperclip className="w-4 h-4 text-blue-500" />
              <h3 className="font-syne font-bold text-sm text-text uppercase tracking-widest">Attached Evidence</h3>
            </div>
            <div className="p-6 bg-card/10">
               {dispute.evidence_urls && dispute.evidence_urls.length > 0 ? (
                 <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {dispute.evidence_urls.map((url, i) => (
                      <a key={i} href={url} target="_blank" rel="noreferrer" className="block relative group overflow-hidden rounded-xl border border-border/50 aspect-video bg-black/50">
                        <img src={url} alt={`Evidence ${i}`} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                           <span className="text-xs font-bold text-white bg-black/60 px-3 py-1.5 rounded-lg border border-white/20">View Full</span>
                        </div>
                      </a>
                    ))}
                 </div>
               ) : (
                 <p className="text-sm text-muted text-center py-6">No attachments provided.</p>
               )}
            </div>
          </div>
        </div>

        {/* Right Panel: Resolution Adjudication */}
        <div className="panel lg:col-span-1">
          <div className="bg-surface border border-border/60 rounded-2xl sticky top-6 shadow-2xl flex flex-col h-full min-h-[500px]">
             <div className="border-b border-border/50 p-6 bg-primary/5 rounded-t-2xl flex items-center gap-3">
                <Gavel className="w-5 h-5 text-primary" />
                <div>
                  <h3 className="font-syne font-bold text-lg text-text leading-none">Adjudication</h3>
                  <p className="text-xs text-muted mt-1">Determine Escrow outcome</p>
                </div>
             </div>

             <div className="p-6 flex-1 flex flex-col space-y-6">
                
                {isResolved ? (
                   <div className="bg-card rounded-xl p-5 border border-green/30 relative overflow-hidden h-full flex flex-col justify-center">
                      <div className="absolute -right-4 -top-4 opacity-[0.03] scale-150">
                        <Gavel className="w-48 h-48" />
                      </div>
                      <CheckCircle2 className="w-10 h-10 text-green mb-4" />
                      <h4 className="font-syne font-bold text-xl text-text mb-1">Dispute Closed</h4>
                      <p className="text-sm text-text/80 mb-6 font-medium">Ruled in favour of: <span className="capitalize text-green font-bold">{dispute.resolution_winner}</span></p>
                      
                      <div className="space-y-1">
                        <p className="text-xs font-mono uppercase tracking-wider text-muted font-bold">Admin Resolution Notes</p>
                        <div className="bg-surface border border-border/50 rounded-lg p-3">
                          <LongText text={dispute.resolution_notes} collapsedChars={320} className="text-sm text-muted" />
                        </div>
                      </div>
                   </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      <label className="text-xs font-mono font-bold tracking-widest text-muted uppercase">1. Adjudicate in favour of</label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          onClick={() => setWinner('builder')}
                          className={`py-4 px-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all ${
                            winner === 'builder' ? 'bg-primary/10 border-primary shadow-[0_0_15px_rgba(245,166,35,0.1)] text-primary' : 'bg-card border-border/50 text-muted hover:border-primary/50'
                          }`}
                        >
                          🏗️ <span className="text-sm font-bold">Builder</span>
                          <span className="text-[10px] text-center leading-tight opacity-70">Refund to Builder</span>
                        </button>
                        <button
                          onClick={() => setWinner('contractor')}
                          className={`py-4 px-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all ${
                            winner === 'contractor' ? 'bg-green/10 border-green shadow-[0_0_15px_rgba(34,197,94,0.1)] text-green' : 'bg-card border-border/50 text-muted hover:border-green/50'
                          }`}
                        >
                          👷 <span className="text-sm font-bold">Contractor</span>
                          <span className="text-[10px] text-center leading-tight opacity-70">Release to Contractor</span>
                        </button>
                      </div>
                    </div>

                    {winner && (
                      <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                        <label className="text-xs font-mono font-bold tracking-widest text-muted uppercase flex items-center justify-between">
                          <span>2. Final Transfer Amount</span>
                          <span className="text-[10px] text-primary">Max: {formatAmount(dispute.project?.escrow_amount || 0)}</span>
                        </label>
                        <div className="relative">
                           <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted font-mono font-bold pb-0.5">₹</span>
                           <input 
                             type="number"
                             value={refundAmount}
                             onChange={(e) => setRefundAmount(e.target.value)}
                             placeholder={(dispute.project?.escrow_amount || 0).toString()}
                             className="w-full bg-card border border-border/50 rounded-xl py-3 pl-8 pr-4 text-text font-mono font-bold focus:outline-none focus:border-primary/50 transition-colors"
                           />
                        </div>
                        <p className="text-[10px] text-muted italic">Funds will be immediately moved out of Escrow upon resolution.</p>
                      </div>
                    )}

                    <div className="space-y-3 flex-1">
                      <label className="text-xs font-mono font-bold tracking-widest text-muted uppercase">3. Official Ruling Notes</label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value.slice(0, RESOLUTION_NOTES_MAX_LENGTH))}
                        placeholder="State the reasons for this decision. This will be visible to both parties..."
                        className="w-full h-32 px-4 py-3 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors resize-none placeholder:text-muted/50"
                      />
                      <p className="text-right text-xs text-muted">{notes.length}/{RESOLUTION_NOTES_MAX_LENGTH}</p>
                    </div>
                  </>
                )}

             </div>
             
             {!isResolved && (
               <div className="p-6 border-t border-border/50 bg-card/30">
                  <button 
                     onClick={() => setModalOpen(true)}
                     disabled={actionLoading || !winner || notes.trim().length === 0}
                     className="w-full flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-primary text-bg font-bold text-sm hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(245,166,35,0.2)]"
                  >
                     <AlertTriangle className="w-4 h-4" /> Finalize Resolution
                  </button>
               </div>
             )}
          </div>
        </div>
      </div>

      <AdminActionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={handleResolve}
        loading={actionLoading}
        title="Finalize Dispute Resolution"
        description={`You are about to legally adjudicate this dispute in favour of the ${winner}. ${refundAmount ? `₹${refundAmount}` : 'The full escrow balance'} will be transferred to them. This action is final and irrecoverable.`}
        actionLabel="Execute Ruling & Transfer Funds"
        isDestructive={true}
        requireConfirmationText={true}
        confirmationPhrase={`I rule for the ${winner}`}
      />
    </div>
  )
}
