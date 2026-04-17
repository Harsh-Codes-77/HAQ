'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Rocket,
  Calendar,
  IndianRupee,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { gsap } from '@/lib/gsap'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount } from '@/lib/format'

export type BidMilestone = {
  id: string
  title: string
  amount: number
  deadline?: string
}

type BidSubmissionFormProps = {
  projectId: string
  projectTitle: string
  projectBudget: number
  projectDuration: number
  projectMilestones: BidMilestone[]
  contractorProfileCompletion?: number
  onSuccessAction: (bidId: string) => void
}

type BidSuccessState = {
  bidId: string
  bidAmount: number
  rankPosition?: number | null
  totalRanked?: number | null
}

const todayISO = () => new Date().toISOString().slice(0, 10)

const formatCurrency = (value: number) => abbreviateAmount(Number(value || 0))

const toNumber = (value: string | number) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

const toDateLabel = (isoDate: string) => {
  if (!isoDate) return 'Not set'
  const date = new Date(isoDate)
  if (!Number.isFinite(date.getTime())) return 'Invalid date'
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const addDays = (startDate: string, days: number) => {
  const base = new Date(startDate)
  if (!Number.isFinite(base.getTime())) return null
  const next = new Date(base)
  next.setDate(next.getDate() + Math.max(0, days))
  return next
}

export default function BidSubmissionForm({
  projectId,
  projectTitle,
  projectBudget,
  projectDuration,
  projectMilestones,
  contractorProfileCompletion = 0,
  onSuccessAction,
}: BidSubmissionFormProps) {
  const { user } = useUser()

  const [bidAmountInput, setBidAmountInput] = useState(String(Math.round(projectBudget || 0)))
  const [proposedDurationDays, setProposedDurationDays] = useState(Math.max(1, Number(projectDuration || 1)))
  const [proposedStartDate, setProposedStartDate] = useState(todayISO())
  const [coverMessage, setCoverMessage] = useState('')
  const [approach, setApproach] = useState('')
  const [approachOpen, setApproachOpen] = useState(false)
  const [milestonesOpen, setMilestonesOpen] = useState(false)
  const [milestoneAmounts, setMilestoneAmounts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {}
    for (const milestone of projectMilestones) {
      initial[milestone.id] = Number(milestone.amount || 0)
    }
    return initial
  })

  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState<BidSuccessState | null>(null)

  const approachBodyRef = useRef<HTMLDivElement>(null)
  const milestoneBodyRef = useRef<HTMLDivElement>(null)
  const successIconRef = useRef<HTMLDivElement>(null)

  const bidAmount = toNumber(bidAmountInput)
  const budget = Math.max(0, Number(projectBudget || 0))
  const budgetPercent = budget > 0 ? (bidAmount / budget) * 100 : 0
  const savingsAmount = budget - bidAmount
  const savingsPercent = budget > 0 ? ((budget - bidAmount) / budget) * 100 : 0
  const completionDate = addDays(proposedStartDate, proposedDurationDays)
  const profileCompletion = Math.max(0, Number(contractorProfileCompletion || 0))
  const isProfileIncomplete = profileCompletion < 50

  const timelineDelta = proposedDurationDays - Number(projectDuration || 0)
  const coverCount = coverMessage.trim().length
  const approachCount = approach.trim().length

  const milestoneRows = useMemo(
    () =>
      projectMilestones.map((milestone) => ({
        ...milestone,
        yourAmount: Number(milestoneAmounts[milestone.id] ?? milestone.amount ?? 0),
      })),
    [milestoneAmounts, projectMilestones],
  )

  const milestoneOriginalTotal = milestoneRows.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const milestoneYourTotal = milestoneRows.reduce((sum, row) => sum + Number(row.yourAmount || 0), 0)
  const milestoneMismatch = milestonesOpen && Math.abs(milestoneYourTotal - bidAmount) > 1

  const requiredReady = bidAmount > 0 && coverCount >= 100
  const canSubmit = requiredReady && !milestoneMismatch && !isProfileIncomplete

  const estimatedScore = useMemo(() => {
    if (budget <= 0) return 60
    const priceScore = Math.max(0, Math.min(40, Math.round(20 + ((budget - bidAmount) / budget) * 100)))
    const speedBaseDuration = Math.max(1, Number(projectDuration || 1))
    const speedScore = Math.max(
      0,
      Math.min(20, Math.round(10 + ((speedBaseDuration - proposedDurationDays) / speedBaseDuration) * 20)),
    )
    const detailScore = coverCount >= 500 ? 10 : coverCount >= 250 ? 7 : coverCount >= 100 ? 4 : 0
    return Math.max(0, Math.min(100, 30 + priceScore + speedScore + detailScore))
  }, [bidAmount, budget, coverCount, projectDuration, proposedDurationDays])

  useEffect(() => {
    const node = approachBodyRef.current
    if (!node) return

    gsap.killTweensOf(node)
    if (approachOpen) {
      gsap.fromTo(
        node,
        { height: 0, autoAlpha: 0 },
        {
          height: node.scrollHeight,
          autoAlpha: 1,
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
      autoAlpha: 0,
      duration: 0.24,
      ease: 'power2.inOut',
    })
  }, [approachOpen])

  useEffect(() => {
    const node = milestoneBodyRef.current
    if (!node) return

    gsap.killTweensOf(node)
    if (milestonesOpen) {
      gsap.fromTo(
        node,
        { height: 0, autoAlpha: 0 },
        {
          height: node.scrollHeight,
          autoAlpha: 1,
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
      autoAlpha: 0,
      duration: 0.24,
      ease: 'power2.inOut',
    })
  }, [milestonesOpen])

  useEffect(() => {
    if (!success || !successIconRef.current) return

    gsap.fromTo(
      successIconRef.current,
      { scale: 0.6, autoAlpha: 0 },
      { scale: 1, autoAlpha: 1, duration: 0.5, ease: 'back.out(1.7)' },
    )
  }, [success])

  const buildPayload = () => {
    const proposedMilestones = milestonesOpen
      ? milestoneRows.map((row) => ({
          milestone_id: row.id,
          proposed_amount: Number(row.yourAmount || 0),
        }))
      : []

    return {
      project_id: projectId,
      bid_amount: bidAmount,
      cover_message: coverMessage.trim(),
      approach: approach.trim() || undefined,
      proposed_duration_days: proposedDurationDays,
      proposed_start_date: proposedStartDate,
      proposed_milestones: proposedMilestones,
    }
  }

  const handleSubmitIntent = () => {
    if (!canSubmit) {
      if (isProfileIncomplete) {
        toast.error('Your profile must be at least 50% complete to submit bids')
      } else if (coverCount < 100) {
        toast.error('Add more detail to your pitch before submitting')
      } else if (milestoneMismatch) {
        toast.error('Milestone amounts must match your bid amount')
      }
      return
    }

    setConfirming(true)
  }

  const handleConfirmSubmit = async () => {
    if (!user?.id || submitting) return

    setSubmitting(true)
    try {
      const response = await api.post('/bids/submit', buildPayload(), {
        headers: authHeaders(user.id),
      })

      const bidId = String(response.data?.bid_id || '')
      if (!bidId) {
        throw new Error('Bid submitted but no bid id returned')
      }

      let rankPosition: number | null = null
      let totalRanked: number | null = null

      try {
        const detail = await api.get(`/bids/${bidId}`, { headers: authHeaders(user.id) })
        rankPosition = detail.data?.rank_position ?? null
        totalRanked = detail.data?.total_ranked ?? null
      } catch {
        // Ranking is optional in success state.
      }

      setSuccess({
        bidId,
        bidAmount,
        rankPosition,
        totalRanked,
      })
      onSuccessAction(bidId)
      toast.success('Bid submitted successfully')
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to submit bid')
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="rounded-2xl border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.08)] p-6 text-center">
        <div ref={successIconRef} className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[rgba(34,197,94,0.4)] bg-[rgba(34,197,94,0.16)]">
          <CheckCircle2 className="h-8 w-8 text-[#22C55E]" />
        </div>

        <h3 className="font-syne text-2xl font-bold text-text">Bid Submitted Successfully</h3>
        <p className="mt-2 text-sm text-muted">{formatCurrency(success.bidAmount)} bid placed on {projectTitle}.</p>
        <p className="mt-1 text-sm text-muted">The builder has been notified and your bid is now in the comparison list.</p>

        <div className="mx-auto mt-4 max-w-md rounded-xl border border-border/70 bg-card p-3 text-left text-sm">
          {success.rankPosition && success.totalRanked ? (
            <>
              <p className="font-semibold text-text">Your bid is currently ranked #{success.rankPosition} out of {success.totalRanked} bids.</p>
              <p className="mt-1 text-xs text-muted">Ranking considers price competitiveness, contractor rating, and timeline speed.</p>
            </>
          ) : (
            <>
              <p className="font-semibold text-text">Your bid has been added to the project bidding pool.</p>
              <p className="mt-1 text-xs text-muted">Ranking updates as more contractors place bids.</p>
            </>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link href="/contractor/bids" className="btn-primary rounded-xl px-4 py-2 text-sm">View My Bids</Link>
          <Link href="/contractor/browse" className="rounded-xl border border-border/80 px-4 py-2 text-sm font-semibold text-muted hover:text-text">Browse More Projects</Link>
        </div>
      </div>
    )
  }

  if (confirming) {
    return (
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/8 p-6">
        <h3 className="font-syne text-xl font-bold text-text">Confirm Your Bid</h3>
        <div className="mt-4 space-y-2 rounded-xl border border-border/70 bg-card p-4 text-sm text-muted">
          <p><span className="font-medium text-text">Project:</span> {projectTitle}</p>
          <p><span className="font-medium text-text">Your Bid:</span> {formatCurrency(bidAmount)} ({savingsPercent.toFixed(1)}% {savingsPercent >= 0 ? 'below' : 'above'} budget)</p>
          <p><span className="font-medium text-text">Timeline:</span> {proposedDurationDays} days</p>
        </div>

        <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-sm text-amber-200">
          <p className="font-medium">Price is locked after submission.</p>
          <p className="mt-1 text-xs text-amber-200/90">You can update your message later, but changing bid amount can impact fairness of live bidding.</p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="rounded-xl border border-border/80 px-4 py-2 text-sm font-semibold text-muted hover:text-text"
          >
            Edit Bid
          </button>
          <button
            type="button"
            onClick={handleConfirmSubmit}
            disabled={submitting}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting your bid...
              </>
            ) : (
              <>
                <Rocket className="h-4 w-4" />
                Confirm and Submit
              </>
            )}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {isProfileIncomplete ? (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm">
          <p className="font-semibold text-amber-200">⚠️ Your profile is {profileCompletion}% complete.</p>
          <p className="mt-1 text-amber-100/90">Complete at least 50% to bid on projects.</p>
          <Link href="/contractor/profile" className="mt-2 inline-flex text-xs font-semibold text-amber-200 underline">
            Complete Profile →
          </Link>
        </section>
      ) : null}

      <section className="rounded-2xl border border-border/70 bg-card p-5">
        <h3 className="font-syne text-xl font-bold text-text">Your Bid Price</h3>
        <p className="mt-1 text-sm text-muted">Set your final price for this project.</p>

        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-primary/40 bg-bg px-4 py-3">
          <IndianRupee className="h-6 w-6 text-primary" />
          <input
            type="number"
            value={bidAmountInput}
            min={0}
            onChange={(event) => setBidAmountInput(event.target.value)}
            className="w-full bg-transparent text-center font-syne text-3xl font-bold text-text outline-none"
            placeholder="Enter your bid"
          />
        </div>

        <div className="mt-4 rounded-xl border border-border/70 bg-bg p-3 text-sm">
          <div className="flex items-center justify-between py-1 text-muted">
            <span>Builder&apos;s Budget</span>
            <span className="font-semibold text-text">{formatCurrency(budget)} (100%)</span>
          </div>
          <div className="flex items-center justify-between py-1 text-muted">
            <span>Your Bid</span>
            <span className="font-semibold text-text">{formatCurrency(bidAmount)} ({budgetPercent.toFixed(1)}%)</span>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 py-2">
            <span className="text-muted">Your Savings</span>
            <span className={`font-semibold ${savingsAmount >= 0 ? 'text-[#22C55E]' : 'text-[#F97316]'}`}>
              {formatCurrency(savingsAmount)} ({savingsPercent.toFixed(1)}%)
            </span>
          </div>
          <p className={`text-xs font-semibold ${savingsPercent >= 0 ? 'text-[#22C55E]' : 'text-[#F97316]'}`}>
            Status: {savingsPercent >= 0 ? `${savingsPercent.toFixed(1)}% below budget` : `${Math.abs(savingsPercent).toFixed(1)}% above budget`}
          </p>
        </div>

        {savingsPercent < 0 ? (
          <div className="mt-3 rounded-xl border border-[#F97316]/45 bg-[#F97316]/10 p-3 text-sm text-[#FCD7A3]">
            <p className="font-semibold">Your bid is above the builder&apos;s budget.</p>
            <p className="mt-1 text-xs">Proceed only if your approach clearly justifies the premium.</p>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-border/70 bg-card p-5">
        <h3 className="font-syne text-xl font-bold text-text">Your Timeline</h3>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-bg p-3">
            <label className="text-xs uppercase tracking-[0.14em] text-muted">How many days to complete?</label>
            <input
              type="number"
              min={1}
              max={1095}
              value={proposedDurationDays}
              onChange={(event) => setProposedDurationDays(Math.max(1, Math.min(1095, Number(event.target.value || 1))))}
              className="mt-2 w-full rounded-lg border border-border/70 bg-card px-3 py-2 text-sm text-text outline-none focus:border-primary/50"
            />
            <p className="mt-2 text-xs text-muted">Original timeline: {projectDuration} days</p>
            {timelineDelta < 0 ? (
              <p className="mt-1 text-xs text-[#22C55E]">{Math.abs(timelineDelta)} days faster than required</p>
            ) : timelineDelta === 0 ? (
              <p className="mt-1 text-xs text-muted">Same as required</p>
            ) : (
              <p className="mt-1 text-xs text-amber-300">{timelineDelta} days longer than required</p>
            )}
          </div>

          <div className="rounded-xl border border-border/70 bg-bg p-3">
            <label className="text-xs uppercase tracking-[0.14em] text-muted">Proposed start date</label>
            <input
              type="date"
              min={todayISO()}
              value={proposedStartDate}
              onChange={(event) => setProposedStartDate(event.target.value)}
              className="mt-2 w-full rounded-lg border border-border/70 bg-card px-3 py-2 text-sm text-text outline-none focus:border-primary/50"
            />
            <p className="mt-2 text-xs text-muted inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              Completion: {completionDate ? toDateLabel(completionDate.toISOString().slice(0, 10)) : 'Invalid date'}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card p-5">
        <h3 className="font-syne text-xl font-bold text-text">Your Pitch to the Builder</h3>
        <textarea
          value={coverMessage}
          onChange={(event) => setCoverMessage(event.target.value)}
          rows={6}
          placeholder="Introduce yourself and explain why you are the best fit for this project. Mention relevant experience, similar work delivered, your plan, team size, and execution confidence."
          className="mt-3 w-full rounded-xl border border-border/70 bg-bg px-3 py-2.5 text-sm text-text placeholder:text-muted outline-none focus:border-primary/50"
        />
        <p className={`mt-2 text-xs ${coverCount < 100 ? 'text-[#EF4444]' : coverCount < 500 ? 'text-amber-300' : 'text-[#22C55E]'}`}>
          {coverCount < 100
            ? `Add more detail (${coverCount}/100 minimum)`
            : coverCount < 500
              ? `${coverCount}/1000`
              : `${coverCount}/1000 - Great detail`}
        </p>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card p-5">
        <button
          type="button"
          onClick={() => setApproachOpen((open) => !open)}
          className="flex w-full items-center justify-between"
        >
          <span className="font-syne text-lg font-bold text-text">Technical Approach (optional)</span>
          {approachOpen ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
        </button>

        <div ref={approachBodyRef} className="overflow-hidden" style={{ height: 0, opacity: 0 }}>
          <textarea
            value={approach}
            onChange={(event) => setApproach(event.target.value)}
            rows={4}
            maxLength={500}
            placeholder="Describe your technical methodology for execution, resource planning, and quality controls."
            className="mt-3 w-full rounded-xl border border-border/70 bg-bg px-3 py-2.5 text-sm text-text placeholder:text-muted outline-none focus:border-primary/50"
          />
          <p className="mt-2 text-xs text-muted">{approachCount}/500</p>
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card p-5">
        <button
          type="button"
          onClick={() => setMilestonesOpen((open) => !open)}
          className="flex w-full items-center justify-between"
        >
          <span className="font-syne text-lg font-bold text-text">Adjust Milestone Payments (optional)</span>
          {milestonesOpen ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
        </button>
        {!milestonesOpen ? <p className="mt-2 text-xs text-muted">Keep builder&apos;s original milestone payment schedule</p> : null}

        <div ref={milestoneBodyRef} className="overflow-hidden" style={{ height: 0, opacity: 0 }}>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="text-muted">
                  <th className="pb-2 font-semibold">Milestone</th>
                  <th className="pb-2 font-semibold">Original</th>
                  <th className="pb-2 font-semibold">Your Amount</th>
                  <th className="pb-2 font-semibold">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {milestoneRows.map((row) => {
                  const diff = row.yourAmount - Number(row.amount || 0)
                  return (
                    <tr key={row.id}>
                      <td className="py-2 text-text">{row.title}</td>
                      <td className="py-2 text-muted">{formatCurrency(Number(row.amount || 0))}</td>
                      <td className="py-2">
                        <input
                          type="number"
                          min={0}
                          value={row.yourAmount}
                          onChange={(event) => {
                            const value = Math.max(0, Number(event.target.value || 0))
                            setMilestoneAmounts((previous) => ({ ...previous, [row.id]: value }))
                          }}
                          className="w-28 rounded-lg border border-border/70 bg-bg px-2 py-1 text-xs text-text outline-none focus:border-primary/50"
                        />
                      </td>
                      <td className={`py-2 ${diff === 0 ? 'text-muted' : diff > 0 ? 'text-[#F97316]' : 'text-[#22C55E]'}`}>
                        {formatCurrency(diff)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className={`mt-3 rounded-xl border px-3 py-2 text-xs ${milestoneMismatch ? 'border-[#EF4444]/45 bg-[#EF4444]/10 text-[#EF4444]' : 'border-border/70 bg-bg text-muted'}`}>
            <p>Original Total: <span className="font-semibold text-text">{formatCurrency(milestoneOriginalTotal)}</span></p>
            <p>Your Total: <span className="font-semibold text-text">{formatCurrency(milestoneYourTotal)}</span></p>
            <p>Must equal your bid: <span className="font-semibold text-text">{formatCurrency(bidAmount)}</span></p>
            {milestoneMismatch ? <p className="mt-1 font-medium">Milestone amounts must sum to your bid.</p> : null}
          </div>
        </div>
      </section>

      {requiredReady ? (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/8 p-4 text-sm">
          <h4 className="font-semibold text-amber-200">Your Bid Summary</h4>
          <div className="mt-2 space-y-1 text-muted">
            <p>Bid Amount: <span className="font-semibold text-text">{formatCurrency(bidAmount)}</span></p>
            <p>
              vs Budget:{' '}
              <span className={savingsPercent >= 0 ? 'font-semibold text-[#22C55E]' : 'font-semibold text-[#F97316]'}>
                {Math.abs(savingsPercent).toFixed(1)}% {savingsPercent >= 0 ? 'below budget' : 'above budget'}
              </span>
            </p>
            <p>Timeline: <span className="font-semibold text-text">{proposedDurationDays} days</span> ({timelineDelta <= 0 ? `${Math.abs(timelineDelta)} days faster` : `${timelineDelta} days slower`})</p>
            <p>Your Score: <span className="font-semibold text-text">Estimated ~{estimatedScore}/100</span></p>
          </div>
          <p className="mt-2 text-xs text-muted">Higher scores are usually favored in builder comparison views.</p>
        </section>
      ) : null}

      <button
        type="button"
        onClick={handleSubmitIntent}
        disabled={!canSubmit || submitting}
        className="btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
        Submit My Bid
      </button>

      {!requiredReady ? (
        <div className="rounded-xl border border-border/70 bg-bg p-3 text-xs text-muted">
          <p className="inline-flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
            Bid amount and a 100+ character pitch are required before submission.
          </p>
        </div>
      ) : null}

      {isProfileIncomplete ? (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100/90">
          Complete your profile to at least 50% before submitting this bid.
        </div>
      ) : null}
    </div>
  )
}
