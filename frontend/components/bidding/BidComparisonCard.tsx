'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Star,
  UserCircle2,
} from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount, getInitials } from '@/lib/format'
import { gsap } from '@/lib/gsap'
import type { BidMessage, ProjectBid } from '@/hooks/useProjectBids'

type MilestoneLite = {
  id: string
  title: string
  amount: number
}

type BidComparisonCardProps = {
  bid: ProjectBid
  projectBudget: number
  projectStatus: string
  projectTimelineDays: number
  projectMilestones: MilestoneLite[]
  lowestBid: number
  avgBid: number
  highestBid: number
  isTopThree: boolean
  isRecommended: boolean
  onAcceptBidAction: (bid: ProjectBid) => void
}

type ContractorProfile = {
  id: string
  full_name: string
  city?: string | null
  state?: string | null
  profile_photo_url?: string | null
  rating?: number | null
  specializations?: string[] | null
  bio?: string | null
  gst_number?: string | null
  aadhaar_verified?: boolean | null
  insurance_verified?: boolean | null
  bocw_verified?: boolean | null
  available_for_work?: boolean | null
  response_rate?: number | null
  created_at?: string | null
  company_name?: string | null
  gst_masked?: string | null
  gst_verified?: boolean
  review_count?: number
  avg_rating?: number
  total_projects?: number
  active_projects?: number
  on_time_rate?: number
  total_value_handled?: number
  repeat_rate?: number
}

const toFinite = (value: unknown, fallback = 0) => {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, value))

const formatCurrency = (value: number) => abbreviateAmount(toFinite(value))

const formatDate = (value?: string | null) => {
  if (!value) return 'Not set'
  const parsed = new Date(value)
  if (!Number.isFinite(parsed.getTime())) return 'Not set'
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed)
}

const formatDateShort = (value?: string | null) => {
  if (!value) return '--'
  const parsed = new Date(value)
  if (!Number.isFinite(parsed.getTime())) return '--'
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(parsed)
}

const scoreStyle = (score: number) => {
  if (score >= 80) {
    return {
      ring: 'rgba(34, 197, 94, 0.95)',
      tone: 'border-green/40 bg-green/10 text-green',
    }
  }
  if (score >= 60) {
    return {
      ring: 'rgba(245, 158, 11, 0.95)',
      tone: 'border-amber-400/45 bg-amber-400/12 text-amber-300',
    }
  }
  return {
    ring: 'rgba(148, 163, 184, 0.95)',
    tone: 'border-border/80 bg-surface text-muted',
  }
}

const rankPosition = (value: number, min: number, max: number) => {
  if (max <= min) return 50
  return clamp(((value - min) / (max - min)) * 100, 0, 100)
}

export default function BidComparisonCard({
  bid,
  projectBudget,
  projectStatus,
  projectTimelineDays,
  projectMilestones,
  lowestBid,
  avgBid,
  highestBid,
  isTopThree,
  isRecommended,
  onAcceptBidAction,
}: BidComparisonCardProps) {
  const { user } = useUser()

  const [coverExpanded, setCoverExpanded] = useState(false)
  const [messageOpen, setMessageOpen] = useState(false)
  const [threadLoading, setThreadLoading] = useState(false)
  const [threadLoaded, setThreadLoaded] = useState(false)
  const [messages, setMessages] = useState<BidMessage[]>([])
  const [messageInput, setMessageInput] = useState('')
  const [sendingMessage, setSendingMessage] = useState(false)

  const [profileOpen, setProfileOpen] = useState(false)
  const [profileLoading, setProfileLoading] = useState(false)
  const [contractorProfile, setContractorProfile] = useState<ContractorProfile | null>(null)
  const coverExpandRef = useRef<HTMLDivElement>(null)

  const cardScore = clamp(toFinite(bid.score, 0), 0, 100)
  const scoreTheme = scoreStyle(cardScore)

  const contractorName = bid.contractor_name || bid.contractor?.full_name || 'Contractor'
  const contractorCity = bid.contractor_city || bid.contractor?.city || 'City not available'
  const contractorRating = toFinite(bid.contractor_rating ?? bid.contractor?.rating, 0)
  const contractorReviews = toFinite(bid.contractor_reviews ?? bid.contractor?.total_reviews, 0)

  const bidAmount = toFinite(bid.bid_amount)
  const safeBudget = Math.max(0, toFinite(projectBudget))
  const amountDiff = safeBudget - bidAmount
  const amountPct = safeBudget > 0 ? (Math.abs(amountDiff) / safeBudget) * 100 : 0
  const isBudgetSaving = amountDiff >= 0

  const proposedDurationDays = Math.max(0, toFinite(bid.proposed_duration_days, 0))
  const timelineDelta = proposedDurationDays - Math.max(0, projectTimelineDays)

  const topSpecializations = Array.isArray(bid.contractor_specializations)
    ? bid.contractor_specializations.slice(0, 2)
    : Array.isArray(bid.contractor?.specializations)
      ? (bid.contractor?.specializations || []).slice(0, 2)
      : []

  const normalizedProposals = useMemo(() => {
    const source = Array.isArray(bid.proposed_milestones) ? bid.proposed_milestones : []
    return source
      .map((entry) => {
        const milestoneId = String(entry?.milestone_id || '')
        const proposedAmount = toFinite(entry?.proposed_amount, NaN)
        if (!milestoneId || !Number.isFinite(proposedAmount)) return null

        const original = projectMilestones.find((milestone) => milestone.id === milestoneId)
        if (!original) return null

        const diff = proposedAmount - toFinite(original.amount)
        if (Math.abs(diff) < 1) return null

        return {
          id: milestoneId,
          title: original.title,
          originalAmount: toFinite(original.amount),
          proposedAmount,
          diff,
        }
      })
      .filter(Boolean) as Array<{
      id: string
      title: string
      originalAmount: number
      proposedAmount: number
      diff: number
    }>
  }, [bid.proposed_milestones, projectMilestones])

  const totalMilestoneAdjustment = normalizedProposals.reduce((sum, row) => sum + row.diff, 0)

  const coverMessage = String(bid.cover_message || '').trim()
  const approachMessage = String(bid.approach || '').trim()
  const coverHead = coverMessage.length > 120 ? coverMessage.slice(0, 120) : coverMessage
  const coverTail = coverMessage.length > 120 ? coverMessage.slice(120) : ''
  const approachPreview = approachMessage.length > 80 ? `${approachMessage.slice(0, 80)}...` : approachMessage

  const rangeValues = [bidAmount, lowestBid, avgBid, highestBid, safeBudget].filter((value) => Number.isFinite(value))
  const rangeMin = rangeValues.length > 0 ? Math.min(...rangeValues) : 0
  const rangeMax = rangeValues.length > 0 ? Math.max(...rangeValues) : 1
  const markerPosition = rankPosition(bidAmount, rangeMin, rangeMax)

  const canAccept = projectStatus === 'open' && bid.status === 'active'

  const panelClass = useMemo(() => `message-panel-${bid.id.replace(/[^a-zA-Z0-9_-]/g, '')}`, [bid.id])

  useEffect(() => {
    if (!messageOpen) return
    gsap.from(`.${panelClass}`, {
      height: 0,
      opacity: 0,
      duration: 0.3,
      ease: 'power2.out',
    })
  }, [messageOpen, panelClass])

  useEffect(() => {
    if (!coverExpandRef.current || !coverTail) return

    const node = coverExpandRef.current
    gsap.killTweensOf(node)

    if (coverExpanded) {
      gsap.fromTo(
        node,
        { height: 0, opacity: 0 },
        {
          height: node.scrollHeight,
          opacity: 1,
          duration: 0.28,
          ease: 'power2.out',
          onComplete: () => {
            gsap.set(node, { height: 'auto' })
          },
        },
      )
      return
    }

    gsap.to(node, {
      height: 0,
      opacity: 0,
      duration: 0.24,
      ease: 'power2.inOut',
    })
  }, [coverExpanded, coverTail])

  const loadThread = async () => {
    if (threadLoaded || threadLoading || !user?.id) return

    setThreadLoading(true)
    try {
      const detail = await api.get(`/api/bids/${bid.id}`, { headers: authHeaders(user.id) })
      setMessages((detail.data?.messages || []) as BidMessage[])
      setThreadLoaded(true)
    } catch (err: unknown) {
      toast.error(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to load bid messages')
    } finally {
      setThreadLoading(false)
    }
  }

  const handleToggleMessagePanel = async () => {
    const next = !messageOpen
    setMessageOpen(next)
    if (next) {
      await loadThread()
    }
  }

  const handleSendMessage = async () => {
    if (!user?.id || sendingMessage) return

    const body = messageInput.trim()
    if (!body) {
      toast.error('Please write a message first')
      return
    }

    const optimisticId = `temp-${Date.now()}`
    const optimisticMessage: BidMessage = {
      id: optimisticId,
      message: body,
      created_at: new Date().toISOString(),
      sender: {
        id: user.id,
        full_name: user.fullName || user.firstName || 'You',
        role: 'builder',
        profile_photo_url: user.imageUrl || null,
      },
    }

    setMessages((current) => [...current, optimisticMessage])
    setMessageInput('')
    setSendingMessage(true)

    try {
      const response = await api.post(
        `/api/bids/${bid.id}/message`,
        { message: body },
        { headers: authHeaders(user.id) },
      )

      const inserted = response.data?.message

      setMessages((current) =>
        current.map((message) =>
          message.id === optimisticId
            ? {
                id: String(inserted?.id || optimisticId),
                message: String(inserted?.message || body),
                created_at: String(inserted?.created_at || optimisticMessage.created_at),
                sender: optimisticMessage.sender,
              }
            : message,
        ),
      )
    } catch (err: unknown) {
      setMessages((current) => current.filter((message) => message.id !== optimisticId))
      setMessageInput(body)
      toast.error(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to send message')
    } finally {
      setSendingMessage(false)
    }
  }

  const openProfileModal = async () => {
    setProfileOpen(true)
    if (contractorProfile || profileLoading || !user?.id || !bid.contractor?.id) return

    setProfileLoading(true)
    try {
      const profileResponse = await api.get(`/api/contractors/${bid.contractor.id}`, {
        headers: authHeaders(user.id),
      })
      setContractorProfile(profileResponse.data as ContractorProfile)
    } catch (err: unknown) {
      toast.error(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to load contractor profile')
    } finally {
      setProfileLoading(false)
    }
  }

  return (
    <article
      className={`builder-bid-card rounded-xl border bg-card p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/40 ${
        isTopThree
          ? 'border-amber-300/40 shadow-[0_0_0_1px_rgba(251,191,36,0.2),0_0_18px_rgba(251,191,36,0.12)]'
          : 'border-border/80'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="h-12 w-12 shrink-0 rounded-full border border-border/80 bg-surface flex items-center justify-center text-sm font-bold text-text">
            {getInitials(contractorName || 'Contractor')}
          </div>

          <div className="min-w-0">
            <p className="truncate font-syne text-base font-bold text-text">{contractorName}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1">
                <Star className="h-3.5 w-3.5 text-amber-300" />
                {contractorRating.toFixed(1)} ({contractorReviews} reviews)
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {contractorCity}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(bid.contractor_aadhaar_verified ?? bid.contractor?.aadhaar_verified) ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-green/35 bg-green/10 px-2 py-1 text-[11px] font-semibold text-green">
              <ShieldCheck className="h-3.5 w-3.5" /> HAQ Verified
            </span>
          ) : null}

          <div
            className={`relative h-12 w-12 rounded-full border ${scoreTheme.tone}`}
            style={{
              backgroundImage: `conic-gradient(${scoreTheme.ring} ${cardScore * 3.6}deg, rgba(148, 163, 184, 0.2) 0deg)`,
            }}
            aria-label={`Bid score ${cardScore}`}
          >
            <div className="absolute inset-1.5 rounded-full bg-card flex items-center justify-center text-xs font-bold text-text">
              {cardScore}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl border border-border/70 bg-surface p-4 lg:grid-cols-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted">Bid Amount</p>
          <p className={`mt-1 font-syne text-2xl font-bold ${isBudgetSaving ? 'text-green' : 'text-red'}`}>
            {formatCurrency(bidAmount)}
          </p>
          <p className={`text-xs ${isBudgetSaving ? 'text-green' : 'text-red'}`}>
            {amountPct.toFixed(1)}% {isBudgetSaving ? 'below' : 'above'} budget
          </p>
          <span
            className={`mt-2 inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${
              isBudgetSaving ? 'bg-green/12 text-green border border-green/30' : 'bg-red/12 text-red border border-red/30'
            }`}
          >
            {isBudgetSaving
              ? `Saves you ${formatCurrency(Math.abs(amountDiff))}`
              : `${formatCurrency(Math.abs(amountDiff))} over budget`}
          </span>
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted">Proposed Timeline</p>
          <p className="mt-1 text-xl font-bold text-text">{proposedDurationDays} days</p>
          <p className="mt-0.5 text-xs text-muted">Start: {formatDateShort(bid.proposed_start_date)}</p>
          <p className="text-xs text-muted">Done: {formatDateShort(bid.proposed_end_date)}</p>
          <p className={`mt-1 text-xs ${timelineDelta < 0 ? 'text-green' : timelineDelta > 0 ? 'text-amber-300' : 'text-muted'}`}>
            {timelineDelta < 0
              ? `${Math.abs(timelineDelta)} days faster`
              : timelineDelta > 0
                ? `${Math.abs(timelineDelta)} days slower`
                : 'Same timeline'}
          </p>
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted">Contractor</p>
          <p className="mt-1 text-sm text-text">{toFinite(bid.contractor?.total_reviews ?? bid.contractor_reviews, 0)} projects on HAQ</p>
          <p className="text-sm text-text">{toFinite(bid.contractor?.years_experience, 0)} years experience</p>
          <p className="mt-1 text-xs text-muted">Specializations: {topSpecializations.length > 0 ? topSpecializations.join(', ') : 'General contracting'}</p>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <span className={`${bid.contractor?.aadhaar_verified ? 'text-green' : 'text-muted'}`}>Aadhaar</span>
            <span className={`${bid.contractor_gst_verified || bid.contractor?.gst_number ? 'text-green' : 'text-muted'}`}>GST</span>
            <span className={`${bid.contractor?.bocw_verified ? 'text-green' : 'text-muted'}`}>BOCW</span>
            <span className={`${bid.contractor?.insurance_verified ? 'text-green' : 'text-muted'}`}>Insurance</span>
          </div>
        </div>
      </div>

      {isTopThree ? (
        <div className="mt-3 inline-flex rounded-full border border-amber-300/35 bg-amber-300/12 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
          ⭐ Top Bid
        </div>
      ) : null}

      <div className="mt-4 rounded-xl border border-border/70 bg-surface p-3">
        <p className="text-sm text-muted">
          {coverHead || 'No cover message provided.'}
          {!coverExpanded && coverTail ? '...' : ''}
        </p>

        {coverTail ? (
          <div ref={coverExpandRef} className="overflow-hidden" style={{ height: 0, opacity: 0 }}>
            <p className="text-sm text-muted">{coverTail}</p>
          </div>
        ) : null}

        {coverTail ? (
          <button
            type="button"
            onClick={() => setCoverExpanded((open) => !open)}
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary"
          >
            {coverExpanded ? (
              <>
                Show less <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Show more <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        ) : null}

        {approachPreview ? (
          <p className="mt-2 text-xs text-muted/85">
            <span className="font-semibold text-muted">Technical Approach:</span> {approachPreview}
          </p>
        ) : null}
      </div>

      {normalizedProposals.length > 0 ? (
        <div className="mt-4 rounded-xl border border-amber-400/35 bg-amber-400/8 p-3">
          <p className="text-sm font-semibold text-amber-300">Contractor proposed different milestone amounts</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[420px] text-xs">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1.5">Milestone</th>
                  <th className="py-1.5">Original</th>
                  <th className="py-1.5">Proposed</th>
                </tr>
              </thead>
              <tbody>
                {normalizedProposals.map((row) => (
                  <tr key={row.id} className="border-t border-amber-300/20 text-text">
                    <td className="py-1.5 pr-2">{row.title}</td>
                    <td className="py-1.5 pr-2">{formatCurrency(row.originalAmount)}</td>
                    <td className="py-1.5">
                      {formatCurrency(row.proposedAmount)}
                      <span className={`ml-1 ${row.diff <= 0 ? 'text-green' : 'text-amber-300'}`}>
                        ({row.diff <= 0 ? '-' : '+'}{formatCurrency(Math.abs(row.diff))})
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-amber-100/90">
            Total difference: {totalMilestoneAdjustment < 0 ? '-' : '+'}
            {formatCurrency(Math.abs(totalMilestoneAdjustment))} adjustment
          </p>
        </div>
      ) : null}

      <div className="mt-4 rounded-xl border border-border/70 bg-surface p-3">
        <div className="grid grid-cols-2 gap-2 text-[11px] text-muted sm:grid-cols-4">
          <p>Lowest: <span className="text-text">{formatCurrency(lowestBid)}</span></p>
          <p>Average: <span className="text-text">{formatCurrency(avgBid)}</span></p>
          <p>Highest: <span className="text-text">{formatCurrency(highestBid)}</span></p>
          <p>Budget: <span className="text-text">{formatCurrency(safeBudget)}</span></p>
        </div>

        <div className="relative mt-2 h-2 rounded-full bg-[linear-gradient(90deg,rgba(34,197,94,0.55),rgba(59,130,246,0.45),rgba(245,158,11,0.55))]">
          <span
            className="absolute -top-1 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-card bg-primary shadow-[0_0_0_4px_rgba(37,99,235,0.2)]"
            style={{ left: `${markerPosition}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-muted">
          This bid: <span className="font-semibold text-text">{formatCurrency(bidAmount)}</span>
        </p>
      </div>

      {isRecommended ? (
        <div className="mt-4 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary">
          ⭐ HAQ Recommends this bid based on price, rating, and timeline.
        </div>
      ) : null}

      <div className="mt-4 border-t border-border/70 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onAcceptBidAction(bid)}
            disabled={!canAccept}
            className="btn-primary rounded-lg px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-55"
          >
            ✅ Accept This Bid
          </button>

          <button
            type="button"
            onClick={handleToggleMessagePanel}
            className="inline-flex items-center gap-1 rounded-lg border border-border/80 px-3 py-2 text-sm text-muted hover:text-text"
          >
            <MessageCircle className="h-4 w-4" /> 💬 Ask a Question
          </button>

          <button
            type="button"
            onClick={openProfileModal}
            className="inline-flex items-center gap-1 rounded-lg border border-border/80 px-3 py-2 text-sm text-muted hover:text-text"
          >
            <UserCircle2 className="h-4 w-4" /> 👁 View Full Profile
          </button>
        </div>

        {messageOpen ? (
          <div className={`${panelClass} mt-3 rounded-xl border border-border/70 bg-surface p-3`}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Bid Discussion</p>

            <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-border/70 bg-card p-2">
              {threadLoading ? (
                <p className="text-xs text-muted">Loading messages...</p>
              ) : messages.length === 0 ? (
                <p className="text-xs text-muted">No messages yet. Start the conversation.</p>
              ) : (
                messages.map((message) => {
                  const isMine = message.sender?.id === user?.id
                  return (
                    <div key={message.id} className={`rounded-lg px-2 py-1.5 text-xs ${isMine ? 'bg-primary/15 text-text' : 'bg-surface text-muted'}`}>
                      <p className="font-semibold text-text">{isMine ? 'You' : message.sender?.full_name || 'Contractor'}</p>
                      <p className="mt-0.5 break-words">{message.message}</p>
                      <p className="mt-0.5 text-[10px] text-muted">{formatDate(message.created_at)}</p>
                    </div>
                  )
                })
              )}
            </div>

            <div className="mt-2 flex gap-2">
              <input
                value={messageInput}
                onChange={(event) => setMessageInput(event.target.value.slice(0, 500))}
                placeholder="Ask about timeline, scope, or materials..."
                className="w-full rounded-lg border border-border/70 bg-card px-3 py-2 text-sm text-text outline-none focus:border-primary/60"
              />
              <button
                type="button"
                onClick={handleSendMessage}
                disabled={sendingMessage}
                className="rounded-lg border border-primary/50 px-3 py-2 text-sm font-semibold text-primary disabled:opacity-60"
              >
                {sendingMessage ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send'}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {profileOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-border/70 bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-syne text-xl font-bold text-text">Contractor Profile</h3>
                <p className="text-sm text-muted">Detailed credentials and performance summary</p>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="rounded-lg border border-border/70 px-2.5 py-1.5 text-xs text-muted"
              >
                Close
              </button>
            </div>

            {profileLoading ? (
              <div className="mt-6 flex items-center justify-center gap-2 text-sm text-muted">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading profile...
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-border/70 bg-surface p-4">
                  <p className="font-semibold text-text">{contractorProfile?.full_name || contractorName}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 text-amber-300" />
                      {(contractorProfile?.avg_rating ?? contractorRating).toFixed(1)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {contractorProfile?.city || contractorCity}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {contractorProfile?.total_projects || 0} completed projects
                    </span>
                  </p>
                  {contractorProfile?.bio ? <p className="mt-2 text-sm text-muted">{contractorProfile.bio}</p> : null}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-border/70 bg-surface p-3 text-sm text-muted">
                    <p className="font-semibold text-text">Verification</p>
                    <p className="mt-1 inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5 text-green" /> Aadhaar: {contractorProfile?.aadhaar_verified ? 'Verified' : 'Pending'}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5 text-green" /> GST: {contractorProfile?.gst_verified ? 'Verified' : 'Pending'}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5 text-green" /> BOCW: {contractorProfile?.bocw_verified ? 'Verified' : 'Pending'}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5 text-green" /> Insurance: {contractorProfile?.insurance_verified ? 'Verified' : 'Pending'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-surface p-3 text-sm text-muted">
                    <p className="font-semibold text-text">Performance</p>
                    <p className="mt-1">Review count: {contractorProfile?.review_count || contractorReviews}</p>
                    <p className="mt-1">On-time rate: {contractorProfile?.on_time_rate || 0}%</p>
                    <p className="mt-1">Repeat-hire rate: {contractorProfile?.repeat_rate || 0}%</p>
                    <p className="mt-1">Response rate: {toFinite(contractorProfile?.response_rate, 0)}%</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </article>
  )
}
