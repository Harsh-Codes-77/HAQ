'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { CheckCircle2, Loader2, Mailbox, Sparkles } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount } from '@/lib/format'
import { gsap } from '@/lib/gsap'
import BidComparisonCard from '@/components/bidding/BidComparisonCard'
import { type ProjectBid, useProjectBids } from '@/hooks/useProjectBids'

type MilestoneLite = {
  id: string
  title: string
  amount: number
}

type BuilderBidsTabProps = {
  projectId: string
  projectBudget: number
  projectStatus: 'open' | 'funded' | 'in_progress' | 'completed' | 'disputed' | 'cancelled'
  projectMilestones?: MilestoneLite[]
  projectStartDate?: string | null
  projectEndDate?: string | null
  onBidCountChangeAction?: (count: number) => void
  onBidAcceptedAction?: () => void | Promise<void>
}

type AcceptState = {
  bid: ProjectBid
  message: string
  loading: boolean
  success: boolean
  rejectedCount: number
}

const SORT_OPTIONS = [
  { key: 'score', label: '⭐ Recommended' },
  { key: 'price_low', label: '₹ Price: Low-High' },
  { key: 'price_high', label: '₹ Price: High-Low' },
  { key: 'rating', label: '🌟 Rating' },
  { key: 'fastest', label: '⚡ Fastest' },
  { key: 'newest', label: '🕐 Newest' },
] as const

const toFinite = (value: unknown, fallback = 0) => {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

const formatCurrency = (value: number) => abbreviateAmount(toFinite(value))

const computeTimelineDays = (start?: string | null, end?: string | null) => {
  if (!start || !end) return 0
  const startTime = new Date(start).getTime()
  const endTime = new Date(end).getTime()
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) return 0
  return Math.ceil((endTime - startTime) / (1000 * 60 * 60 * 24))
}

const formatDate = (value?: string | null) => {
  if (!value) return 'Not set'
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return 'Not set'
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

export default function BuilderBidsTab({
  projectId,
  projectBudget,
  projectStatus,
  projectMilestones = [],
  projectStartDate,
  projectEndDate,
  onBidCountChangeAction,
  onBidAcceptedAction,
}: BuilderBidsTabProps) {
  const { user } = useUser()

  const [sortKey, setSortKey] = useState<(typeof SORT_OPTIONS)[number]['key']>('score')
  const [acceptState, setAcceptState] = useState<AcceptState | null>(null)
  const [closeModalOpen, setCloseModalOpen] = useState(false)
  const [closingBidding, setClosingBidding] = useState(false)

  const { bids, stats, loading, error, refetch } = useProjectBids({
    projectId,
    status: 'active',
    sort: sortKey,
    poll_interval_ms: projectStatus === 'open' ? 10000 : 20000,
  })

  const previousBidCountRef = useRef<number>(0)
  const bidsListRef = useRef<HTMLDivElement>(null)
  const successIconRef = useRef<HTMLDivElement>(null)

  const timelineDays = useMemo(() => computeTimelineDays(projectStartDate, projectEndDate), [projectEndDate, projectStartDate])

  const totalBids = toFinite(stats?.total_bids, 0)
  const activeBids = toFinite(stats?.active_bids, 0)
  const lowestBid = toFinite(stats?.lowest_bid, 0)
  const avgBid = toFinite(stats?.avg_bid, 0)
  const highestBid = toFinite(stats?.highest_bid, 0)
  const notifiedContractors = toFinite(stats?.notified_contractors, 0)

  const potentialSavings = Math.max(0, toFinite(projectBudget) - (lowestBid > 0 ? lowestBid : toFinite(projectBudget)))
  const canCloseBiddingWithoutSelecting = projectStatus === 'open' && totalBids > 0 && activeBids > 0

  const scoreRankedIds = useMemo(
    () =>
      [...bids]
        .sort((a, b) => toFinite(b.score, 0) - toFinite(a.score, 0))
        .slice(0, 3)
        .map((bid) => bid.id),
    [bids],
  )

  const recommendedBidId = useMemo(
    () =>
      [...bids].sort((a, b) => {
        const scoreDiff = toFinite(b.score, 0) - toFinite(a.score, 0)
        if (scoreDiff !== 0) return scoreDiff
        return toFinite(a.bid_amount) - toFinite(b.bid_amount)
      })[0]?.id,
    [bids],
  )

  const distributionBuckets = useMemo(() => {
    const amounts = bids.map((bid) => toFinite(bid.bid_amount, 0)).filter((value) => value > 0)
    if (amounts.length === 0) {
      const base = toFinite(projectBudget, 0)
      return [
        { label: formatCurrency(base * 0.85), count: 0, height: 6 },
        { label: formatCurrency(base), count: 0, height: 6 },
        { label: formatCurrency(base * 1.15), count: 0, height: 6 },
      ]
    }

    const min = Math.min(...amounts)
    const max = Math.max(...amounts)
    const span = Math.max(1, max - min)
    const step = span / 3

    const buckets = [0, 0, 0]
    amounts.forEach((amount) => {
      const bucketIndex = Math.min(2, Math.max(0, Math.floor((amount - min) / Math.max(step, 1))))
      buckets[bucketIndex] += 1
    })

    const peak = Math.max(...buckets, 1)

    return buckets.map((count, index) => {
      const labelValue = min + (step * index) + step / 2
      return {
        label: formatCurrency(labelValue),
        count,
        height: Math.max(8, Math.round((count / peak) * 48)),
      }
    })
  }, [bids, projectBudget])

  const minRange = useMemo(() => {
    const values = [lowestBid, avgBid, highestBid, toFinite(projectBudget)].filter((value) => Number.isFinite(value) && value > 0)
    if (values.length === 0) return 0
    return Math.min(...values)
  }, [avgBid, highestBid, lowestBid, projectBudget])

  const maxRange = useMemo(() => {
    const values = [lowestBid, avgBid, highestBid, toFinite(projectBudget)].filter((value) => Number.isFinite(value) && value > 0)
    if (values.length === 0) return 1
    return Math.max(...values)
  }, [avgBid, highestBid, lowestBid, projectBudget])

  const budgetPosition = useMemo(() => {
    if (maxRange <= minRange) return 50
    return Math.max(0, Math.min(100, ((toFinite(projectBudget) - minRange) / (maxRange - minRange)) * 100))
  }, [maxRange, minRange, projectBudget])

  useEffect(() => {
    previousBidCountRef.current = activeBids
    onBidCountChangeAction?.(activeBids)
  }, [activeBids, onBidCountChangeAction])

  useEffect(() => {
    if (!bidsListRef.current) return
    gsap.fromTo(
      bidsListRef.current.querySelectorAll('.builder-bid-card'),
      { y: 14, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        stagger: 0.05,
        duration: 0.24,
        ease: 'power2.out',
      },
    )
  }, [bids, sortKey])

  useEffect(() => {
    if (!acceptState?.success || !successIconRef.current) return
    gsap.fromTo(
      successIconRef.current,
      { scale: 0.6, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.45, ease: 'back.out(1.6)' },
    )
  }, [acceptState?.success])

  useEffect(() => {
    if (!projectId || !user?.id || !['open', 'funded'].includes(projectStatus)) return

    const timer = setInterval(async () => {
      const payload = await refetch()
      const latestCount = toFinite(payload?.stats?.active_bids, 0)
      const previousCount = previousBidCountRef.current

      if (latestCount > previousCount) {
        toast.success('New bid received! 🎉')
        gsap.from('.bids-tab-badge', {
          scale: 1.5,
          backgroundColor: '#22C55E',
          duration: 0.6,
          ease: 'back.out(2)',
        })
      }

      previousBidCountRef.current = latestCount
      onBidCountChangeAction?.(latestCount)
    }, 30000)

    return () => clearInterval(timer)
  }, [onBidCountChangeAction, projectId, projectStatus, refetch, user?.id])

  const openAcceptModal = (bid: ProjectBid) => {
    setAcceptState({
      bid,
      message: '',
      loading: false,
      success: false,
      rejectedCount: 0,
    })
  }

  const closeAcceptModal = async () => {
    const wasSuccess = Boolean(acceptState?.success)
    setAcceptState(null)

    if (wasSuccess) {
      await refetch()
      await onBidAcceptedAction?.()
    }
  }

  const handleConfirmAccept = async () => {
    if (!user?.id || !acceptState || acceptState.loading) return

    setAcceptState((current) => (current ? { ...current, loading: true } : current))
    try {
      const response = await api.put(
        `/bids/${acceptState.bid.id}/accept`,
        { message_to_contractor: acceptState.message.trim() || undefined },
        { headers: authHeaders(user.id) },
      )

      setAcceptState((current) =>
        current
          ? {
              ...current,
              loading: false,
              success: true,
              rejectedCount: toFinite(response.data?.bids_rejected, 0),
            }
          : current,
      )
      await refetch()
      onBidCountChangeAction?.(0)
    } catch (err: unknown) {
      setAcceptState((current) => (current ? { ...current, loading: false } : current))
      toast.error(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to accept bid')
    }
  }

  const handleCloseBiddingWithoutSelecting = async () => {
    if (!user?.id || closingBidding) return

    setClosingBidding(true)
    try {
      const response = await api.put(
        `/projects/${projectId}/close-bidding`,
        {},
        { headers: authHeaders(user.id) },
      )

      toast.success(response.data?.message || 'Bidding closed successfully')
      setCloseModalOpen(false)
      await refetch()
      onBidCountChangeAction?.(0)
    } catch (err: unknown) {
      toast.error(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to close bidding')
    } finally {
      setClosingBidding(false)
    }
  }

  if (loading) {
    return (
      <section className="tab-content space-y-4">
        <div className="h-24 rounded-xl border border-border/70 bg-card pulse" />
        <div className="h-16 rounded-xl border border-border/70 bg-card pulse" />
        <div className="h-40 rounded-xl border border-border/70 bg-card pulse" />
      </section>
    )
  }

  if (error) {
    return (
      <section className="tab-content rounded-xl border border-red/35 bg-red/10 p-4 text-sm text-red">
        {error}
        <button type="button" onClick={() => void refetch()} className="ml-2 underline">
          Retry
        </button>
      </section>
    )
  }

  if (projectStatus === 'open' && totalBids === 0) {
    return (
      <section className="tab-content space-y-4">
        <div className="min-h-[300px] rounded-xl border border-border/70 bg-card p-8 text-center">
          <Mailbox className="mx-auto h-12 w-12 text-muted" />
          <h3 className="mt-3 font-syne text-2xl font-bold text-text">No bids yet</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
            Contractors matching your requirements have been notified. Bids typically start coming in within 24-48 hours.
          </p>

          <div className="mx-auto mt-5 max-w-2xl rounded-xl border border-amber-400/35 bg-amber-400/8 p-4 text-left">
            <p className="font-semibold text-amber-200">Tips to get more bids faster:</p>
            <ul className="mt-2 space-y-1 text-sm text-amber-100/90">
              <li>Make sure your project description is detailed</li>
              <li>A clear milestone structure attracts serious contractors</li>
              <li>Consider widening your city or specialization requirements</li>
            </ul>
            <Link href={`/builder/projects/${projectId}?edit=1`} className="mt-3 inline-block text-sm font-semibold text-amber-200 underline">
              Edit Project Requirements
            </Link>
          </div>

          <p className="mt-4 text-sm text-muted">{notifiedContractors} contractors were notified about your project</p>
        </div>
      </section>
    )
  }

  return (
    <section className="tab-content space-y-4">
      <div className="rounded-xl border border-border/70 bg-card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="rounded-lg border border-primary/35 bg-primary/10 p-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-primary">Total Bids</p>
            <p className="mt-1 text-xl font-bold text-text">{totalBids}</p>
          </div>
          <div className="rounded-lg border border-green/30 bg-green/10 p-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-green">Lowest Bid</p>
            <p className="mt-1 text-xl font-bold text-text">{formatCurrency(lowestBid)}</p>
          </div>
          <div className="rounded-lg border border-border/80 bg-surface p-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted">Avg Bid</p>
            <p className="mt-1 text-xl font-bold text-text">{formatCurrency(avgBid)}</p>
          </div>
          <div className="rounded-lg border border-green/30 bg-green/10 p-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-green">Potential Savings</p>
            <p className="mt-1 text-xl font-bold text-text">{formatCurrency(potentialSavings)}</p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-border/70 bg-surface p-3">
          <div className="grid grid-cols-3 gap-2">
            {distributionBuckets.map((bucket) => (
              <div key={bucket.label} className="rounded-md border border-border/70 bg-card p-2 text-center">
                <p className="text-[11px] text-muted">{bucket.label}</p>
                <div className="mt-2 flex h-14 items-end justify-center">
                  <div
                    className="w-7 rounded-t bg-primary/70"
                    style={{ height: `${bucket.height}px` }}
                    aria-label={`${bucket.count} bids in ${bucket.label}`}
                  />
                </div>
                <p className="mt-1 text-xs text-text">{bucket.count} bids</p>
              </div>
            ))}
          </div>

          <div className="relative mt-3 h-2 rounded-full bg-border/60">
            <span
              className="absolute -top-2 h-6 w-0 border-l-2 border-dashed border-amber-400"
              style={{ left: `${budgetPosition}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-amber-200">Your Budget: {formatCurrency(projectBudget)}</p>
        </div>
      </div>

      <div className="rounded-xl border border-border/70 bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs uppercase tracking-[0.14em] text-muted">Sorted by:</p>
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setSortKey(option.key)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  sortKey === option.key
                    ? 'border-primary bg-primary text-white'
                    : 'border-border/80 bg-card text-muted hover:text-text'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <p className="text-sm text-muted">Showing {bids.length} bids</p>
        </div>
      </div>

      <div ref={bidsListRef} className="space-y-4">
        {bids.map((bid) => (
          <BidComparisonCard
            key={bid.id}
            bid={bid}
            projectBudget={projectBudget}
            projectStatus={projectStatus}
            projectTimelineDays={timelineDays}
            projectMilestones={projectMilestones}
            lowestBid={lowestBid || toFinite(projectBudget)}
            avgBid={avgBid || toFinite(projectBudget)}
            highestBid={highestBid || toFinite(projectBudget)}
            isTopThree={scoreRankedIds.includes(bid.id)}
            isRecommended={recommendedBidId === bid.id}
            onAcceptBidAction={openAcceptModal}
          />
        ))}
      </div>

      {acceptState ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-[480px] rounded-xl border border-border/70 bg-card p-5">
            {acceptState.success ? (
              <div className="text-center">
                <div ref={successIconRef} className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-green/40 bg-green/10">
                  <CheckCircle2 className="h-9 w-9 text-green" />
                </div>
                <h3 className="font-syne text-2xl font-bold text-text">Contractor Hired Successfully!</h3>
                <p className="mt-2 text-sm text-muted">{acceptState.bid.contractor_name || acceptState.bid.contractor?.full_name || 'Contractor'} has been notified.</p>
                <p className="mt-1 text-sm text-muted">{acceptState.rejectedCount} other bidders have been notified they were not selected.</p>
                <p className="mt-1 text-sm text-muted">Next step: Fund the project escrow to begin work.</p>

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Link href="/builder/payments#fund" className="btn-primary rounded-lg px-4 py-2 text-sm">
                    Fund Escrow Now
                  </Link>
                  <button
                    type="button"
                    onClick={() => void closeAcceptModal()}
                    className="rounded-lg border border-border/70 px-4 py-2 text-sm text-muted"
                  >
                    Back to Project
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h3 className="text-lg font-bold text-text">Confirm Bid Acceptance</h3>
                <p className="mt-1 text-sm text-muted">This action cannot be undone.</p>

                <div className="mt-4 rounded-xl border border-border/70 bg-surface p-3 text-sm text-muted">
                  <p className="font-semibold text-text">Hiring: {acceptState.bid.contractor_name || acceptState.bid.contractor?.full_name || 'Contractor'}</p>
                  <p className="mt-1 text-xs text-muted">
                    {(toFinite(acceptState.bid.contractor_rating ?? acceptState.bid.contractor?.rating, 0)).toFixed(1)}
                    {' '}• {acceptState.bid.contractor_city || acceptState.bid.contractor?.city || 'City'}
                    {' '}• {(acceptState.bid.contractor_aadhaar_verified ?? acceptState.bid.contractor?.aadhaar_verified) ? 'HAQ Verified' : 'Verification pending'}
                  </p>

                  <div className="mt-3 space-y-1">
                    <p className="flex justify-between"><span>Winning Bid:</span><span className="text-text">{formatCurrency(toFinite(acceptState.bid.bid_amount))}</span></p>
                    <p className="flex justify-between"><span>Original Budget:</span><span className="text-text">{formatCurrency(projectBudget)}</span></p>
                    <p className="flex justify-between"><span>You Save:</span><span className="text-green">{formatCurrency(Math.max(0, toFinite(projectBudget) - toFinite(acceptState.bid.bid_amount)))}</span></p>
                    <p className="flex justify-between"><span>Timeline:</span><span className="text-text">{toFinite(acceptState.bid.proposed_duration_days, 0)} days</span></p>
                    <p className="flex justify-between"><span>Starts:</span><span className="text-text">{formatDate(acceptState.bid.proposed_start_date)}</span></p>
                    <p className="flex justify-between"><span>Completes:</span><span className="text-text">{formatDate(acceptState.bid.proposed_end_date)}</span></p>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-border/70 bg-surface p-3 text-sm text-muted">
                  <p className="font-semibold text-text">What happens next</p>
                  <p className="mt-1">{Math.max(totalBids - 1, 0)} other bids will be automatically rejected</p>
                  <p>Contractor will be notified immediately</p>
                  <p>Project budget will be updated to {formatCurrency(toFinite(acceptState.bid.bid_amount))}</p>
                  <p>You&apos;ll need to fund escrow to start work</p>
                </div>

                <label className="mt-4 block text-sm text-muted">Send a message to the contractor (optional):</label>
                <textarea
                  rows={3}
                  value={acceptState.message}
                  onChange={(event) =>
                    setAcceptState((current) =>
                      current
                        ? {
                            ...current,
                            message: event.target.value.slice(0, 500),
                          }
                        : current,
                    )
                  }
                  placeholder="Looking forward to working with you! Please bring..."
                  className="mt-2 w-full rounded-xl border border-border/70 bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary/60"
                />
                <p className="mt-1 text-right text-xs text-muted">{acceptState.message.length}/500</p>

                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAcceptState(null)}
                    className="rounded-lg border border-border/70 px-4 py-2 text-sm text-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmAccept}
                    disabled={acceptState.loading}
                    className="btn-primary rounded-lg px-4 py-2 text-sm disabled:opacity-60"
                  >
                    {acceptState.loading ? (
                      <span className="inline-flex items-center gap-1">
                        <Loader2 className="h-4 w-4 animate-spin" /> Accepting...
                      </span>
                    ) : (
                      'Confirm & Accept Bid'
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {closeModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-[460px] rounded-xl border border-border/70 bg-card p-5">
            <h3 className="text-lg font-bold text-text">Close bidding without selecting a contractor?</h3>
            <p className="mt-2 text-sm text-muted">
              All {activeBids} bids will be marked as expired.
              <br />
              Bidders will be notified. You can reopen bidding later.
            </p>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                className="rounded-lg border border-border/70 px-4 py-2 text-sm text-muted"
                disabled={closingBidding}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCloseBiddingWithoutSelecting}
                disabled={closingBidding}
                className="rounded-lg border border-red/45 px-4 py-2 text-sm font-semibold text-red hover:bg-red/10 disabled:opacity-60"
              >
                {closingBidding ? (
                  <span className="inline-flex items-center gap-1">
                    <Loader2 className="h-4 w-4 animate-spin" /> Closing...
                  </span>
                ) : (
                  'Close Bidding Without Selecting'
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {canCloseBiddingWithoutSelecting ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setCloseModalOpen(true)}
            className="rounded-lg border border-red/45 px-3 py-1.5 text-xs font-semibold text-red hover:bg-red/10"
          >
            Close Bidding Without Selecting
          </button>
        </div>
      ) : null}

      <div className="rounded-xl border border-border/70 bg-card p-3 text-xs text-muted">
        <p className="inline-flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Live updates enabled: this tab checks for new bids every 30 seconds.
        </p>
      </div>
    </section>
  )
}
