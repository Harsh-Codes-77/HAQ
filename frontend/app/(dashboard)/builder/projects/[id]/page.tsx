'use client'

import { abbreviateAmount } from '@/lib/format'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import { gsap } from '@/lib/gsap'
import LongText from '@/components/ui/LongText'
import BuilderBidsTab from '@/components/bidding/BuilderBidsTab'

type TabKey = 'overview' | 'bids' | 'milestones' | 'payments' | 'documents' | 'messages' | 'dispute'

type Milestone = {
  id: string
  title: string
  amount: number
  status: 'pending' | 'in_progress' | 'submitted' | 'approved' | 'paid' | 'rejected'
  sequence_order: number
  deadline: string | null
  description?: string | null
  proof_url?: string | null
  proof_description?: string | null
  rejection_reason?: string | null
  submitted_at?: string | null
  paid_at?: string | null
}

type ProjectDetails = {
  id: string
  title: string
  description: string | null
  city: string | null
  state: string | null
  pincode?: string | null
  project_type: 'residential' | 'commercial' | 'industrial' | 'renovation'
  status: 'open' | 'funded' | 'in_progress' | 'completed' | 'disputed' | 'cancelled'
  total_amount: number
  escrow_amount: number
  start_date: string | null
  end_date: string | null
  created_at: string
  special_requirements?: string | null
  builder_notes?: string | null
  contractor_id?: string | null
  bidding_enabled?: boolean
  bidding_closed_at?: string | null
  total_bids?: number
  lowest_bid?: number | null
  highest_bid?: number | null
  contractor?: {
    id: string
    full_name: string
    rating?: number | null
    profile_photo_url?: string | null
    city?: string | null
    gst_number?: string | null
    aadhaar_verified?: boolean | null
    total_reviews?: number | null
  } | null
  milestones: Milestone[]
  total_released?: number
  total_milestones?: number
  completed_milestones?: number
  pending_milestones?: number
}

type PaymentSummary = {
  total_deposited: number
  total_released: number
  platform_fees: number
  tds_deducted: number
  balance: number
}

type Transaction = {
  id: string
  created_at: string
  amount: number
  tds_amount: number
  platform_fee: number
  net_amount: number
  status: string
  type: string
  milestone_id?: string | null
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})
const NOTES_MAX_LENGTH = 5000
const REJECTION_REASON_MAX_LENGTH = 2000

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const formatDate = (value?: string | null) => {
  if (!value) return 'Not set'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not set'
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

const getDaysRemaining = (endDate?: string | null) => {
  if (!endDate) return null
  const now = new Date()
  const end = new Date(endDate)
  now.setHours(0, 0, 0, 0)
  end.setHours(0, 0, 0, 0)
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
}

const getTimelineElapsed = (startDate?: string | null, endDate?: string | null) => {
  if (!startDate || !endDate) return 0
  const s = new Date(startDate).getTime()
  const e = new Date(endDate).getTime()
  const n = new Date().getTime()
  if (!Number.isFinite(s) || !Number.isFinite(e) || s >= e) return 0
  return Math.max(0, Math.min(100, ((n - s) / (e - s)) * 100))
}

const statusStyles: Record<ProjectDetails['status'], string> = {
  open: 'bg-card text-muted border border-border/70',
  funded: 'bg-primary/10 text-primary border border-primary/30',
  in_progress: 'bg-card text-text border border-border/70',
  completed: 'bg-green/10 text-green border border-green/30',
  disputed: 'bg-red/10 text-red border border-red/30',
  cancelled: 'bg-card text-muted border border-border/70',
}

export default function BuilderProjectDetailsPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user } = useUser()

  const projectId = params?.id as string

  const [project, setProject] = useState<ProjectDetails | null>(null)
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [payments, setPayments] = useState<Transaction[]>([])
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummary | null>(null)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('overview')
  const [liveBidCount, setLiveBidCount] = useState<number | null>(null)

  const [approveTarget, setApproveTarget] = useState<Milestone | null>(null)
  const [processingApprove, setProcessingApprove] = useState(false)
  const [rejectReasonById, setRejectReasonById] = useState<Record<string, string>>({})
  const [openRejectId, setOpenRejectId] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [notesStatus, setNotesStatus] = useState<'idle' | 'saving' | 'saved'>('idle')

  const refetchAll = async () => {
    if (!user?.id || !projectId) return
    setLoading(true)
    setError(null)

    try {
      const [projectRes, milestonesRes, paymentSummaryRes, paymentRes] = await Promise.all([
        axios.get<ProjectDetails>(`${API_BASE}/projects/${projectId}`, { headers: authHeaders(user.id) }),
        axios.get<{ milestones: Milestone[] }>(`${API_BASE}/milestones/project/${projectId}`, { headers: authHeaders(user.id) }),
        axios.get<PaymentSummary>(`${API_BASE}/payments/project/${projectId}/summary`, { headers: authHeaders(user.id) }),
        axios.get<{ transactions: Transaction[] }>(`${API_BASE}/payments/project/${projectId}`, { headers: authHeaders(user.id) }),
      ])

      setProject(projectRes.data)
      setMilestones(milestonesRes.data.milestones || projectRes.data.milestones || [])
      setPaymentSummary(paymentSummaryRes.data)
      setPayments(paymentRes.data.transactions || [])
      setNotes(projectRes.data.builder_notes || '')
      setLiveBidCount(Number(projectRes.data.total_bids || 0))
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? err.response?.data?.error || err.message
        : err instanceof Error
          ? err.message
          : 'Failed to load project'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refetchAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, projectId])

  useEffect(() => {
    gsap.fromTo('.tab-content', { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' })
  }, [activeTab])

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'bids') {
      setActiveTab('bids')
    }
  }, [searchParams])

  useEffect(() => {
    if (!(project?.status === 'open' && project?.bidding_enabled && !project?.bidding_closed_at)) return

    const tween = gsap.to('.bidding-dot', {
      scale: 1.4,
      duration: 0.8,
      yoyo: true,
      repeat: -1,
      ease: 'power1.inOut',
    })

    return () => {
      tween.kill()
      gsap.set('.bidding-dot', { clearProps: 'all' })
    }
  }, [project?.bidding_closed_at, project?.bidding_enabled, project?.status])

  useEffect(() => {
    const showBidsTab = project?.status === 'open' || project?.status === 'funded'
    if (activeTab === 'bids' && !showBidsTab) {
      setActiveTab('overview')
    }
  }, [activeTab, project?.status])

  const completedMilestones = useMemo(
    () => milestones.filter((m) => m.status === 'paid' || m.status === 'approved').length,
    [milestones],
  )

  const submittedMilestones = useMemo(() => milestones.filter((m) => m.status === 'submitted').length, [milestones])
  const totalReleased = useMemo(() => payments.filter((p) => p.status === 'completed' && p.type === 'milestone_release').reduce((s, p) => s + Number(p.amount || 0), 0), [payments])

  const milestonesPct = milestones.length > 0 ? (completedMilestones / milestones.length) * 100 : 0
  const releasedPct = project?.total_amount ? (totalReleased / project.total_amount) * 100 : 0
  const timelinePct = getTimelineElapsed(project?.start_date, project?.end_date)
  const isBehind = timelinePct > milestonesPct + 20

  const saveNotes = async () => {
    if (!user?.id || !project) return
    setNotesStatus('saving')
    try {
      await axios.put(`${API_BASE}/projects/${project.id}/notes`, { notes }, { headers: authHeaders(user.id) })
      setNotesStatus('saved')
      setTimeout(() => setNotesStatus('idle'), 1200)
    } catch {
      toast.error('Failed to save notes')
      setNotesStatus('idle')
    }
  }

  const handleApprove = async () => {
    if (!user?.id || !approveTarget) return
    setProcessingApprove(true)
    try {
      const res = await axios.put<{ net_amount: number }>(`${API_BASE}/milestones/${approveTarget.id}/approve`, {}, { headers: authHeaders(user.id) })
      toast.success(`${formatINR(res.data.net_amount)} released to contractor successfully! `)
      setApproveTarget(null)
      await refetchAll()
    } catch {
      toast.error('Payment failed. Please try again.')
    } finally {
      setProcessingApprove(false)
    }
  }

  const handleReject = async (milestoneId: string) => {
    if (!user?.id) return
    const reason = String(rejectReasonById[milestoneId] || '').trim()
    if (reason.length < 20) {
      toast.error('Reason must be at least 20 characters')
      return
    }

    try {
      await axios.put(`${API_BASE}/milestones/${milestoneId}/reject`, { reason }, { headers: authHeaders(user.id) })
      toast.success('Milestone rejected. Contractor notified.')
      setOpenRejectId(null)
      await refetchAll()
    } catch {
      toast.error('Failed to reject milestone')
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-56 rounded bg-border/80 pulse" />
        <div className="h-44 rounded-xl border border-border/70 bg-card pulse" />
        <div className="h-64 rounded-xl border border-border/70 bg-card pulse" />
      </div>
    )
  }

  if (error || !project) {
    return (
      <div className="rounded-xl border border-red/30 bg-red/10 p-4 text-sm text-red">
         {error || 'Project not found'} — <button type="button" className="underline" onClick={() => refetchAll()}>Retry</button>
      </div>
    )
  }

  const daysRemaining = getDaysRemaining(project.end_date)
  const bidsTabVisible = project.status === 'open' || project.status === 'funded'
  const bidsCount = liveBidCount ?? Number(project.total_bids || 0)
  const lowestBid = Number(project.lowest_bid || 0)
  const biddingPotentialSavings = Math.max(0, Number(project.total_amount || 0) - (lowestBid > 0 ? lowestBid : Number(project.total_amount || 0)))
  const durationDays = project.start_date && project.end_date
    ? Math.max(0, Math.ceil((new Date(project.end_date).getTime() - new Date(project.start_date).getTime()) / (1000 * 60 * 60 * 24)))
    : 0

  return (
    <div className="space-y-6 pb-10">
      <div className="text-xs text-muted flex items-center gap-2">
        <Link href="/builder" className="hover:text-text">Builder</Link>
        <span>/</span>
        <Link href="/builder/projects" className="hover:text-text">Projects</Link>
        <span>/</span>
        <span className="text-text truncate max-w-[280px]">{project.title}</span>
      </div>

      <section className="rounded-xl border border-border/70 bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${statusStyles[project.status]}`}>
            {project.status.replaceAll('_', ' ')}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => toast('Edit coming soon')} className="rounded-lg border border-border/70 px-3 py-2 text-sm text-muted hover:text-text"> Edit</button>
            <button type="button" onClick={() => toast('Report coming soon')} className="rounded-lg border border-border/70 px-3 py-2 text-sm text-muted hover:text-text"> Report</button>
            {project.status === 'in_progress' && (
              <button
                type="button"
                onClick={() => router.push(`/builder/disputes?project=${project.id}&raise=1`)}
                className="rounded-lg border border-red/40 px-3 py-2 text-sm text-red"
              >
                 Raise Dispute
              </button>
            )}
          </div>
        </div>

        <h1 className="safe-text mt-4 font-syne text-3xl font-bold text-text">{project.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="safe-text rounded-full bg-surface px-2 py-1">#{project.id.slice(0, 8)}</span>
          <span className="safe-text rounded-full bg-surface px-2 py-1">{project.project_type}</span>
          <span className="safe-text max-w-full rounded-full bg-surface px-2 py-1"> {project.city || '—'}, {project.state || '—'}</span>
          <span className="safe-text rounded-full bg-surface px-2 py-1">Created {formatDate(project.created_at)}</span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-border/70 pt-4 md:grid-cols-4">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted">Total Budget</p>
            <p className="mt-1 text-lg font-bold text-text">{formatINR(project.total_amount || 0)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted">Escrow Locked</p>
            <p className="mt-1 text-lg font-bold text-primary">{formatINR(project.escrow_amount || 0)}</p>
            <p className="text-xs text-muted">{(project.escrow_amount || 0) === 0 ? ' Not funded' : ' Secured'}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted">Start Date</p>
            <p className="mt-1 text-lg font-bold text-text">{formatDate(project.start_date)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted">Deadline</p>
            <p className="mt-1 text-lg font-bold text-text">{formatDate(project.end_date)}</p>
            <p className={`text-xs ${daysRemaining !== null && daysRemaining < 0 ? 'text-red' : 'text-muted'}`}>
              {daysRemaining === null ? '—' : daysRemaining < 0 ? `OVERDUE by ${Math.abs(daysRemaining)} days` : `${daysRemaining} days remaining`}
            </p>
          </div>
        </div>

        {project.status === 'open' && project.bidding_enabled && !project.bidding_closed_at && (
          <div className="mt-4 rounded-xl border border-green/30 bg-green/10 p-4">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-green">
              <span className="bidding-dot inline-flex h-2.5 w-2.5 rounded-full bg-green" />
              🔥 BIDDING IN PROGRESS
            </p>
            <p className="mt-1 text-sm text-green/90">
              {bidsCount} bids received • Lowest: {lowestBid > 0 ? formatINR(lowestBid) : '—'}
            </p>
            <p className="text-sm text-green/90">
              Budget: {formatINR(project.total_amount)} • Potential savings: {formatINR(biddingPotentialSavings)}
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('bids')}
              className="mt-2 text-sm font-semibold text-primary"
            >
              View All Bids →
            </button>
          </div>
        )}
      </section>

      <div className="border-b border-border/70">
        <div className="flex flex-wrap gap-4">
          {[
            ['overview', ' Overview'],
            ...(bidsTabVisible ? [['bids', ' Bids 🔥']] : []),
            ['milestones', ' Milestones'],
            ['payments', ' Payments'],
            ['documents', ' Documents'],
            ['messages', ' Messages'],
            ['dispute', ' Dispute'],
          ].map(([key, label]) => {
              const isBidsTab = key === 'bids'
              const tabClass = activeTab === key
                ? 'text-primary border-primary'
                : isBidsTab
                  ? 'text-primary/80 border-transparent hover:text-primary'
                  : 'text-muted border-transparent hover:text-text'

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key as TabKey)}
                  className={`border-b-2 pb-2 text-sm ${tabClass}`}
                >
                  <span className="inline-flex items-center gap-2">
                    {label}
                    {key === 'bids' && (
                      <span
                        className={`bids-tab-badge inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                          bidsCount > 0 ? 'bg-amber-400 text-black' : 'bg-surface text-muted'
                        }`}
                      >
                        {bidsCount}
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
        </div>
      </div>

      {activeTab === 'bids' && bidsTabVisible && (
        <BuilderBidsTab
          projectId={project.id}
          projectBudget={project.total_amount}
          projectStatus={project.status}
          projectMilestones={milestones.map((milestone) => ({ id: milestone.id, title: milestone.title, amount: milestone.amount }))}
          projectStartDate={project.start_date}
          projectEndDate={project.end_date}
          onBidCountChangeAction={setLiveBidCount}
          onBidAcceptedAction={refetchAll}
        />
      )}

      {activeTab === 'overview' && (
        <section className="tab-content grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
          <div className="min-w-0 space-y-6">
            {!project.contractor_id ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-5 text-center">
                <p className="text-4xl"></p>
                <p className="mt-2 font-semibold text-text">No Contractor Assigned</p>
                <p className="mt-1 text-sm text-muted">Your project is open. Contractors can apply, or you can invite specific contractors.</p>
                <button type="button" onClick={() => router.push('/builder/contractors')} className="mt-4 rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary">Browse Contractors →</button>
              </div>
            ) : (
              <div className="rounded-xl border border-border/70 bg-card p-5">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-full border border-border/70 bg-surface flex items-center justify-center text-sm font-bold text-text">
                    {project.contractor?.full_name?.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase() || 'CT'}
                  </div>
                  <div>
                    <p className="font-semibold text-text">{project.contractor?.full_name || 'Assigned Contractor'}</p>
                    <p className="text-sm text-muted"> {(project.contractor?.rating || 0).toFixed(1)}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-surface px-2 py-1 text-text">{project.contractor?.gst_number ? ' GST Verified' : ' GST'}</span>
                  <span className="rounded-full bg-surface px-2 py-1 text-text">{project.contractor?.aadhaar_verified ? ' Aadhaar' : ' Aadhaar'}</span>
                  <span className="rounded-full bg-surface px-2 py-1 text-text"> BOCW</span>
                  <span className="rounded-full bg-surface px-2 py-1 text-text"> Insurance</span>
                </div>
                <p className="mt-2 text-sm text-muted"> {project.contractor?.city || '—'} | {(project.contractor?.total_reviews || 0)} projects on DROITS</p>
                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={() => toast('Profile page coming soon')} className="rounded-lg border border-border/70 px-3 py-2 text-sm text-muted">View Profile</button>
                  <button type="button" onClick={() => toast('Messaging coming soon')} className="rounded-lg border border-border/70 px-3 py-2 text-sm text-muted">Message</button>
                </div>
              </div>
            )}

            {project.contractor_id && (
              <div className="rounded-xl border border-border/70 bg-card p-5 space-y-4">
                <h3 className="font-semibold text-text">Project Progress</h3>

                <div>
                  <p className="text-sm text-muted">Milestones Completed</p>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface"><div className="h-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, milestonesPct))}%` }} /></div>
                  <p className="mt-1 text-xs text-muted">{completedMilestones} of {milestones.length} milestones ({milestonesPct.toFixed(0)}%)</p>
                </div>

                <div>
                  <p className="text-sm text-muted">Budget Released</p>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface"><div className="h-full bg-green" style={{ width: `${Math.max(0, Math.min(100, releasedPct))}%` }} /></div>
                  <p className="mt-1 text-xs text-muted">{formatINR(totalReleased)} of {formatINR(project.total_amount)} released ({releasedPct.toFixed(0)}%)</p>
                </div>

                <div>
                  <p className="text-sm text-muted">Timeline Elapsed</p>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface"><div className="h-full" style={{ width: `${Math.max(0, Math.min(100, timelinePct))}%`, background: isBehind ? 'var(--red)' : 'var(--primary)' }} /></div>
                  <p className="mt-1 text-xs text-muted">Day {Math.max(0, Math.round((timelinePct / 100) * durationDays))} of {durationDays} days ({timelinePct.toFixed(0)}%)</p>
                  {isBehind && <p className="mt-1 inline-flex rounded-full bg-red/10 px-2 py-0.5 text-xs text-red"> Behind Schedule</p>}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-border/70 bg-card p-5">
              <h3 className="font-semibold text-text">Project Description</h3>
              <LongText
                text={project.description}
                emptyText="No description available."
                collapsedChars={320}
                className="mt-2 break-all text-sm text-muted"
              />
            </div>

            {!!project.special_requirements && (
              <div className="rounded-xl border border-border/70 bg-card p-5">
                <h3 className="font-semibold text-text">Special Requirements</h3>
                <LongText
                  text={project.special_requirements}
                  collapsedChars={260}
                  className="mt-2 break-all text-sm text-muted"
                />
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-6">
            <div className="rounded-xl border border-border/70 bg-card p-5">
              <h3 className="font-semibold text-text">Project at a Glance</h3>
              <div className="mt-3 space-y-2 text-sm">
                <p className="flex justify-between gap-3 text-muted"><span>Project Type:</span><span className="safe-text min-w-0 text-right text-text">{project.project_type}</span></p>
                <p className="flex justify-between gap-3 text-muted"><span>Location:</span><span className="safe-text min-w-0 text-right text-text"> {project.city || '—'}, {project.state || '—'}</span></p>
                <p className="flex justify-between gap-3 text-muted"><span>Pincode:</span><span className="safe-text min-w-0 text-right text-text">{project.pincode || '—'}</span></p>
                <p className="flex justify-between gap-3 text-muted"><span>Duration:</span><span className="safe-text min-w-0 text-right text-text">{durationDays} days</span></p>
                <p className="flex justify-between gap-3 text-muted"><span>Milestones:</span><span className="safe-text min-w-0 text-right text-text">{milestones.length} defined</span></p>
                <p className="flex justify-between gap-3 text-muted"><span>Pending Review:</span><span className={`safe-text min-w-0 text-right ${submittedMilestones > 0 ? 'text-primary font-semibold' : 'text-text'}`}>{submittedMilestones}</span></p>
                <p className="flex justify-between gap-3 text-muted"><span>Total Released:</span><span className="safe-text min-w-0 text-right text-text">{formatINR(totalReleased)}</span></p>
              </div>
            </div>

            <div className={`rounded-xl border p-5 ${(project.escrow_amount || 0) === 0 ? 'border-primary/40 bg-primary/5' : 'border-border bg-card'}`}>
              <h3 className="font-semibold text-text">Escrow Account</h3>
              {(project.escrow_amount || 0) === 0 ? (
                <>
                  <p className="mt-2 text-sm font-semibold text-text"> Escrow Not Funded</p>
                  <p className="mt-1 text-sm text-muted">Fund your project escrow to make it visible to contractors and start work.</p>
                  <button type="button" onClick={() => router.push('/builder/payments')} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">Fund Escrow Now →</button>
                </>
              ) : (
                <>
                  <p className="mt-2 text-2xl font-bold text-primary">{formatINR(project.escrow_amount || 0)}</p>
                  <p className="mt-1 text-sm text-muted"> Secured in DROITS Escrow</p>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface"><div className="h-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, releasedPct))}%` }} /></div>
                  <div className="mt-3 space-y-1 text-xs text-muted">
                    <p className="flex justify-between"><span>Deposited:</span><span className="text-text">{formatINR(project.escrow_amount || 0)}</span></p>
                    <p className="flex justify-between"><span>Released:</span><span className="text-text">{formatINR(totalReleased)}</span></p>
                    <p className="flex justify-between"><span>Balance:</span><span className="text-text">{formatINR((project.escrow_amount || 0) - totalReleased)}</span></p>
                  </div>
                  <button type="button" onClick={() => setActiveTab('payments')} className="mt-3 text-sm font-semibold text-primary">View Full Payments →</button>
                </>
              )}
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-5">
              <h3 className="font-semibold text-text"> Private Notes (only you can see this)</h3>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value.slice(0, NOTES_MAX_LENGTH))}
                onBlur={saveNotes}
                className="mt-3 w-full rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
                rows={5}
                placeholder="Add your private notes here..."
              />
              <p className="mt-1 text-right text-xs text-muted">{notes.length}/{NOTES_MAX_LENGTH}</p>
              <p className="mt-1 text-xs text-muted">
                {notesStatus === 'saving' ? 'Saving...' : notesStatus === 'saved' ? 'Saved ' : 'Auto-saves on blur'}
              </p>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'milestones' && (
        <section className="tab-content rounded-xl border border-border/70 bg-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-text">Milestones ({milestones.length})</h3>
            <button type="button" onClick={() => toast('Coming in next update')} className="rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary">+ Add Milestone</button>
          </div>

          <div className="space-y-4">
            {milestones.map((milestone, idx) => {
              const remainingDays = getDaysRemaining(milestone.deadline)
              const isSubmitted = milestone.status === 'submitted'
              const isPaid = milestone.status === 'paid' || milestone.status === 'approved'
              const isRejected = milestone.status === 'rejected'

              return (
                <article key={milestone.id} className={`rounded-xl border bg-surface p-4 ${isSubmitted ? 'border-primary/50' : isPaid ? 'border-green/40' : isRejected ? 'border-red/40' : 'border-border'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="font-semibold text-text">M{idx + 1} — {milestone.title}</h4>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-text">{formatINR(milestone.amount || 0)}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isSubmitted ? 'bg-primary/15 text-primary' : isPaid ? 'bg-green/15 text-green' : isRejected ? 'bg-red/15 text-red' : 'bg-card text-muted'}`}>
                        {milestone.status}
                      </span>
                    </div>
                  </div>

                  <p className="mt-1 text-sm text-muted">Deadline: {formatDate(milestone.deadline)} • {remainingDays === null ? '—' : remainingDays < 0 ? `OVERDUE by ${Math.abs(remainingDays)} days` : `${remainingDays} days remaining`}</p>
                  {!!milestone.description && (
                    <LongText text={milestone.description} collapsedChars={220} className="mt-1 text-sm text-muted" />
                  )}

                  {isSubmitted && (
                    <div className="mt-3 rounded-xl border border-border/70 bg-card p-3">
                      <p className="text-sm text-muted">⏱ Auto-approves in 72 hours if no action taken</p>
                      {!!milestone.proof_description && (
                        <LongText text={`"${milestone.proof_description}"`} collapsedChars={220} className="mt-1 text-sm italic text-muted" />
                      )}
                      {!!milestone.proof_url && (
                        <a href={milestone.proof_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-primary"> View Photo/Video</a>
                      )}

                      <div className="mt-3 rounded-lg border border-border/70 bg-surface p-3 text-sm">
                        <p className="font-semibold text-text">PAYMENT BREAKDOWN</p>
                        <p className="mt-1 flex justify-between text-muted"><span>Gross Amount:</span><span className="text-text">{formatINR(milestone.amount || 0)}</span></p>
                        <p className="flex justify-between text-muted"><span>TDS (1%):</span><span className="text-text">- {formatINR((milestone.amount || 0) * 0.01)}</span></p>
                        <p className="flex justify-between text-muted"><span>Platform Fee (2.5%):</span><span className="text-text">- {formatINR((milestone.amount || 0) * 0.025)}</span></p>
                        <p className="flex justify-between font-semibold text-text"><span>Net to Contractor:</span><span>{formatINR((milestone.amount || 0) * 0.965)}</span></p>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => setApproveTarget(milestone)} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white"> Approve & Release Payment</button>
                        <button type="button" onClick={() => setOpenRejectId(openRejectId === milestone.id ? null : milestone.id)} className="rounded-lg border border-red/40 px-4 py-2 text-sm font-semibold text-red"> Reject</button>
                      </div>

                      {openRejectId === milestone.id && (
                        <div className="mt-3 rounded-lg border border-border/70 bg-surface p-3">
                          <textarea
                            rows={3}
                            value={rejectReasonById[milestone.id] || ''}
                            onChange={(e) => setRejectReasonById((prev) => ({ ...prev, [milestone.id]: e.target.value.slice(0, REJECTION_REASON_MAX_LENGTH) }))}
                            placeholder="Reason for rejection (required, min 20 chars)..."
                            className="w-full rounded-lg border border-border/70 bg-card px-3 py-2 text-sm text-text outline-none"
                          />
                          <p className="mt-1 text-right text-xs text-muted">{(rejectReasonById[milestone.id] || '').length}/{REJECTION_REASON_MAX_LENGTH}</p>
                          <div className="mt-2 flex gap-2">
                            <button type="button" onClick={() => setOpenRejectId(null)} className="rounded-lg border border-border/70 px-3 py-1.5 text-sm text-muted">Cancel</button>
                            <button type="button" onClick={() => handleReject(milestone.id)} className="rounded-lg bg-red px-3 py-1.5 text-sm font-semibold text-white">Submit Rejection</button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {isPaid && (
                    <div className="mt-3 text-sm text-muted">
                      Net paid: {formatINR((milestone.amount || 0) * 0.965)} • Completed: {formatDate(milestone.paid_at)}
                      <button type="button" onClick={() => toast('Receipt coming soon')} className="ml-2 font-semibold text-primary">View Receipt</button>
                    </div>
                  )}

                  {isRejected && !!milestone.rejection_reason && (
                    <LongText text={`Reason: ${milestone.rejection_reason}`} collapsedChars={220} className="mt-2 text-sm text-red" />
                  )}
                </article>
              )
            })}
          </div>
        </section>
      )}

      {activeTab === 'payments' && (
        <section className="tab-content space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold text-text">Payments Summary</h3>
              <button type="button" onClick={() => toast('Coming soon')} className="rounded-lg border border-border/70 px-3 py-1.5 text-sm text-muted">Download Statement</button>
            </div>
            <div className="grid grid-cols-1 gap-2 text-sm md:grid-cols-5">
              <p className="rounded-lg bg-surface p-3 text-muted">Total Deposited: <span className="font-semibold text-text">{formatINR(paymentSummary?.total_deposited || 0)}</span></p>
              <p className="rounded-lg bg-surface p-3 text-muted">Total Released: <span className="font-semibold text-text">{formatINR(paymentSummary?.total_released || 0)}</span></p>
              <p className="rounded-lg bg-surface p-3 text-muted">Platform Fees: <span className="font-semibold text-text">{formatINR(paymentSummary?.platform_fees || 0)}</span></p>
              <p className="rounded-lg bg-surface p-3 text-muted">TDS Deducted: <span className="font-semibold text-text">{formatINR(paymentSummary?.tds_deducted || 0)}</span></p>
              <p className="rounded-lg bg-surface p-3 text-muted">Balance in Escrow: <span className="font-semibold text-text">{formatINR(paymentSummary?.balance || 0)}</span></p>
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-card p-5">
            <h3 className="mb-3 font-semibold text-text">Payment History</h3>
            {payments.length === 0 ? (
              <p className="text-sm text-muted">No payments yet. Approve milestones to release payments.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-left text-xs uppercase tracking-wide text-muted">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Description</th>
                      <th className="py-2 pr-3">Gross</th>
                      <th className="py-2 pr-3">TDS</th>
                      <th className="py-2 pr-3">Fee</th>
                      <th className="py-2 pr-3">Net</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((txn) => (
                      <tr key={txn.id} className="border-b border-border/70 text-text">
                        <td className="py-2 pr-3">{formatDate(txn.created_at)}</td>
                        <td className="py-2 pr-3">{txn.type.replaceAll('_', ' ')}</td>
                        <td className="py-2 pr-3">{formatINR(txn.amount || 0)}</td>
                        <td className="py-2 pr-3">{formatINR(txn.tds_amount || 0)}</td>
                        <td className="py-2 pr-3">{formatINR(txn.platform_fee || 0)}</td>
                        <td className="py-2 pr-3">{formatINR(txn.net_amount || 0)}</td>
                        <td className="py-2">{txn.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'documents' && (
        <section className="tab-content min-h-[220px] rounded-xl border border-border/70 bg-card p-8 text-center">
          <p className="text-5xl"></p>
          <p className="mt-2 font-semibold text-text">Documents</p>
          <p className="text-sm text-muted">This section will be available in the next update.</p>
        </section>
      )}

      {activeTab === 'messages' && (
        <section className="tab-content min-h-[220px] rounded-xl border border-border/70 bg-card p-8 text-center">
          <p className="text-5xl"></p>
          <p className="mt-2 font-semibold text-text">Messages</p>
          <p className="text-sm text-muted">
            {project.contractor_id ? 'This section will be available in the next update.' : 'Assign contractor first'}
          </p>
        </section>
      )}

      {activeTab === 'dispute' && (
        <section className="tab-content min-h-[220px] rounded-xl border border-border/70 bg-card p-8 text-center">
          <p className="text-5xl"></p>
          <p className="mt-2 font-semibold text-text">Dispute</p>
          <p className="text-sm text-muted">{project.status === 'in_progress' ? 'Review existing disputes or raise a new one for this project.' : 'Only available for active projects'}</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => router.push(`/builder/disputes?project=${project.id}`)}
              className="rounded-lg border border-border/70 px-3 py-2 text-sm text-muted hover:text-text"
            >
              View Project Disputes
            </button>
            {project.status === 'in_progress' && (
              <button
                type="button"
                onClick={() => router.push(`/builder/disputes?project=${project.id}&raise=1`)}
                className="rounded-lg border border-red/40 px-3 py-2 text-sm text-red"
              >
                Raise New Dispute
              </button>
            )}
          </div>
        </section>
      )}

      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-border/70 bg-card p-5">
            <h3 className="text-lg font-bold text-text">Confirm Payment Release</h3>
            <p className="mt-1 text-sm text-muted">This action cannot be undone. Payment will be released immediately.</p>

            <div className="mt-4 rounded-lg border border-border/70 bg-surface p-3 text-sm">
              <p className="flex justify-between text-muted"><span>Gross Amount:</span><span className="text-text">{formatINR(approveTarget.amount || 0)}</span></p>
              <p className="flex justify-between text-muted"><span>TDS (1%):</span><span className="text-text">- {formatINR((approveTarget.amount || 0) * 0.01)}</span></p>
              <p className="flex justify-between text-muted"><span>Platform Fee (2.5%):</span><span className="text-text">- {formatINR((approveTarget.amount || 0) * 0.025)}</span></p>
              <p className="mt-1 flex justify-between font-semibold text-text"><span>Net to Contractor:</span><span>{formatINR((approveTarget.amount || 0) * 0.965)}</span></p>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setApproveTarget(null)} className="rounded-lg border border-border/70 px-4 py-2 text-sm text-muted">Cancel</button>
              <button type="button" onClick={handleApprove} disabled={processingApprove} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {processingApprove ? 'Processing...' : 'Confirm Release →'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        .pulse { animation: pulse 1.4s ease-in-out infinite; }
        @keyframes pulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.85; } }
      `}</style>
    </div>
  )
}
