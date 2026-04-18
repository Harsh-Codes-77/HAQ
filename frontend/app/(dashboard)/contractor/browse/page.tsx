'use client'

import { abbreviateAmount } from '@/lib/format'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Search, MapPin, IndianRupee, Calendar, ChevronRight, CheckCircle } from 'lucide-react'
import { useBrowseProjects } from '@/hooks/useBrowseProjects'
import { useContractorInvitations } from '@/hooks/useContractorInvitations'
import { useContractorProjects } from '@/hooks/useContractorProjects'
import toast from 'react-hot-toast'
import { gsap } from '@/lib/gsap'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const daysUntil = (input?: string | null) => {
  if (!input) return null
  const target = new Date(input)
  if (!Number.isFinite(target.getTime())) return null
  const diffMs = target.getTime() - Date.now()
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24))
}

const getBidDeadlineChip = (bidDeadline?: string | null) => {
  const daysLeft = daysUntil(bidDeadline)

  if (daysLeft === null) {
    return {
      label: '📅 Open bidding',
      className: 'border-border/80 bg-bg text-muted',
    }
  }

  if (daysLeft <= 0) {
    return {
      label: '⏰ Bidding Closed',
      className: 'border-border/80 bg-bg text-muted',
    }
  }

  if (daysLeft <= 1) {
    return {
      label: '🔴 Last day to bid!',
      className: 'border-[rgba(239,68,68,0.55)] bg-[rgba(239,68,68,0.12)] text-[#EF4444] animate-pulse',
    }
  }

  if (daysLeft <= 3) {
    return {
      label: `⚡ ${daysLeft} days left`,
      className: 'border-[rgba(249,115,22,0.45)] bg-[rgba(249,115,22,0.12)] text-[#F97316]',
    }
  }

  if (daysLeft <= 7) {
    return {
      label: `📅 ${daysLeft} days left`,
      className: 'border-[rgba(245,158,11,0.45)] bg-[rgba(245,158,11,0.12)] text-[#F59E0B]',
    }
  }

  return {
    label: `📅 ${daysLeft} days to bid`,
    className: 'border-border/80 bg-bg text-muted',
  }
}

const projectTypeLabels: Record<string, string> = {
  residential: ' Residential',
  commercial: ' Commercial',
  industrial: ' Industrial',
  renovation: ' Renovation',
}

const bidStatusBadgeStyles: Record<string, string> = {
  active: 'border-primary/40 bg-primary/10 text-primary',
  accepted: 'border-[rgba(34,197,94,0.45)] bg-[rgba(34,197,94,0.12)] text-[#22C55E]',
  rejected: 'border-border/80 bg-bg text-muted',
  withdrawn: 'border-border/80 bg-bg text-muted',
  expired: 'border-border/80 bg-bg text-muted',
}

const bidStatusLabels: Record<string, string> = {
  active: 'Active',
  accepted: 'Won',
  rejected: 'Not Selected',
  withdrawn: 'Withdrawn',
  expired: 'Expired',
}

const TABS = ['Open Projects', 'My Invitations', 'Applied'] as const
type Tab = typeof TABS[number]

const budgetRanges = [
  { label: 'All Budgets', value: 'all' },
  { label: 'Under ₹5L', value: 'under5' },
  { label: '₹5L – ₹20L', value: '5to20' },
  { label: '₹20L – ₹1Cr', value: '20to1cr' },
  { label: 'Over ₹1Cr', value: 'over1cr' },
]

function OpenProjectsTab() {
  const [search, setSearch] = useState('')
  const [city, setCity] = useState('all')
  const [type, setType] = useState('all')
  const [budgetRange, setBudgetRange] = useState('all')
  const [sort, setSort] = useState('newest')
  const previousBidCountsRef = useRef<Record<string, number>>({})

  const { projects, total, cities, loading, error } = useBrowseProjects({
    search,
    city,
    type,
    budget_range: budgetRange,
    sort,
    poll_interval_ms: 10000,
  })

  useEffect(() => {
    if (loading) return

    const previous = previousBidCountsRef.current
    for (const project of projects) {
      const currentCount = Number(project.total_bids || 0)
      const prevCount = previous[project.id]

      if (prevCount !== undefined && prevCount !== currentCount) {
        gsap.from(`.bid-count-${project.id}`, {
          scale: 1.3,
          color: '#22C55E',
          duration: 0.4,
        })
      }

      previous[project.id] = currentCount
    }
  }, [loading, projects])

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="w-full rounded-xl border border-border/70 bg-card pl-9 pr-4 py-2.5 text-sm text-text placeholder:text-muted focus:outline-none focus:border-primary/50"
          />
        </div>

        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-xl border border-border/70 bg-card px-3 py-2.5 text-sm text-text focus:outline-none focus:border-primary/50"
        >
          <option value="all">All Types</option>
          <option value="residential">Residential</option>
          <option value="commercial">Commercial</option>
          <option value="industrial">Industrial</option>
          <option value="renovation">Renovation</option>
        </select>

        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-xl border border-border/70 bg-card px-3 py-2.5 text-sm text-text focus:outline-none focus:border-primary/50"
        >
          <option value="all">All Cities</option>
          {cities.map((cityName) => (
            <option key={cityName} value={cityName}>{cityName}</option>
          ))}
        </select>

        <select
          value={budgetRange}
          onChange={(e) => setBudgetRange(e.target.value)}
          className="rounded-xl border border-border/70 bg-card px-3 py-2.5 text-sm text-text focus:outline-none focus:border-primary/50"
        >
          {budgetRanges.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-xl border border-border/70 bg-card px-3 py-2.5 text-sm text-text focus:outline-none focus:border-primary/50"
        >
          <option value="newest">Newest First</option>
          <option value="budget_high">Budget: High to Low</option>
          <option value="deadline">Earliest Deadline</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-3 text-sm text-[#EF4444]">{error}</div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-border/70 bg-card p-5 space-y-3">
              <div className="h-4 w-40 animate-pulse rounded bg-border" />
              <div className="h-3 w-24 animate-pulse rounded bg-border" />
              <div className="h-8 animate-pulse rounded bg-border" />
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-4xl mb-3"></p>
          <p className="font-syne text-lg font-semibold text-text">No live public projects found</p>
          <p className="mt-1 text-sm text-muted">Only open public bidding projects appear here. Try adjusting your filters or check back soon.</p>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted">{total} project{total !== 1 ? 's' : ''} found</p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {projects.map((project) => (
              <div key={project.id} className="rounded-2xl border border-border/70 bg-card p-5 space-y-4 hover:border-border/70 transition-colors">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="text-xs text-muted">{projectTypeLabels[project.project_type] || project.project_type}</span>
                    <div className="flex flex-col items-end gap-1">
                      {(() => {
                        const deadlineChip = getBidDeadlineChip(project.bid_deadline)
                        return (
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${deadlineChip.className}`}>
                            {deadlineChip.label}
                          </span>
                        )
                      })()}
                      {project.my_bid_status && (
                        <span
                          className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            bidStatusBadgeStyles[project.my_bid_status] || 'border-border/80 bg-bg text-muted'
                          }`}
                        >
                          <CheckCircle className="w-2.5 h-2.5" /> {bidStatusLabels[project.my_bid_status] || 'Bid'}
                        </span>
                      )}
                    </div>
                  </div>
                  <h3 className="text-sm font-semibold text-text line-clamp-2">{project.title}</h3>
                  <div className="flex items-center gap-1 mt-1">
                    <MapPin className="w-3 h-3 text-muted" />
                    <p className="text-xs text-muted">{project.city}</p>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <div className="flex items-center gap-1">
                    <IndianRupee className="w-3 h-3 text-muted" />
                    <span className="font-semibold text-text">{formatINR(project.total_amount)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-muted" />
                    <span className="text-muted">
                      {project.end_date ? new Date(project.end_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'TBD'}
                    </span>
                  </div>
                  <span className="text-muted">{project.milestone_count} milestones</span>
                </div>

                {project.description && (
                  <p className="text-xs text-muted line-clamp-2">{project.description}</p>
                )}

                {(() => {
                  const totalBids = Number(project.total_bids || 0)
                  const lowestBid = project.lowest_bid ? Number(project.lowest_bid) : null
                  const budget = Number(project.total_amount || 0)
                  const hasMyBid = Boolean(project.my_bid_id)
                  const myBidStatus = String(project.my_bid_status || '')
                  const myBidAmount = Number(project.my_bid_amount || 0)
                  const hasDiscount = lowestBid !== null && budget > 0
                  const discountPercent = hasDiscount
                    ? ((budget - lowestBid) / budget) * 100
                    : 0

                  return (
                    <div
                      className="grid grid-cols-3 gap-3 rounded-lg border border-primary/20 px-3.5 py-2.5"
                      style={{ backgroundColor: 'rgba(var(--primary-rgb), 0.06)' }}
                    >
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-muted">Total Bids</p>
                        <p className={`bid-count-${project.id} mt-1 text-base font-bold text-primary`}>{totalBids}</p>
                        {totalBids === 0 ? (
                          <p className="text-[11px] font-medium text-[#22C55E] animate-pulse">Be first!</p>
                        ) : (
                          <p className="text-[11px] text-muted">{totalBids} competing</p>
                        )}
                      </div>

                      <div>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-muted">Lowest Bid</p>
                        {lowestBid !== null ? (
                          <>
                            <p className="mt-1 text-base font-bold text-text">{formatINR(lowestBid)}</p>
                            {discountPercent > 0 ? (
                              <p className="text-[11px] text-[#22C55E]">{discountPercent.toFixed(1)}% below budget</p>
                            ) : (
                              <p className="text-[11px] text-muted">At or above budget</p>
                            )}
                          </>
                        ) : (
                          <>
                            <p className="mt-1 text-sm italic text-muted">No bids yet</p>
                            <p className="text-[11px] text-muted">Waiting for first bid</p>
                          </>
                        )}
                      </div>

                      <div>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-muted">Your Bid</p>
                        {hasMyBid ? (
                          <>
                            <p className="mt-1 text-base font-bold text-primary">{formatINR(myBidAmount)}</p>
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                bidStatusBadgeStyles[myBidStatus] || 'border-border/80 bg-bg text-muted'
                              }`}
                            >
                              {bidStatusLabels[myBidStatus] || 'Placed'}
                            </span>
                          </>
                        ) : (
                          <>
                            <p className="mt-1 text-sm text-muted">Not bid yet</p>
                            <p className="text-[11px] text-muted">Place your best offer</p>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })()}

                <div className="flex items-center justify-between">
                  <div className="text-xs text-muted">
                    {project.builder_name}
                    {project.builder_city ? ` · ${project.builder_city}` : ''}
                  </div>
                  {(() => {
                    const hasMyBid = Boolean(project.my_bid_id)
                    const myBidStatus = String(project.my_bid_status || '')
                    const deadlineDaysLeft = daysUntil(project.bid_deadline)
                    const biddingClosed = Boolean(project.bidding_closed_at) || (deadlineDaysLeft !== null && deadlineDaysLeft <= 0)

                    let label = 'View & Place Bid'
                    let className = 'flex items-center gap-1 rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-semibold text-bg bg-primary hover:bg-primary-dark transition-colors'
                    let disabled = false

                    if (myBidStatus === 'accepted') {
                      label = 'You Won!'
                      className = 'flex items-center gap-1 rounded-lg border border-[rgba(34,197,94,0.5)] px-3 py-1.5 text-xs font-semibold text-[#0B0F14] bg-[#22C55E] hover:bg-[#1db44d] transition-colors'
                    } else if (myBidStatus === 'rejected') {
                      label = 'Not Selected'
                      className = 'flex items-center gap-1 rounded-lg border border-border/80 px-3 py-1.5 text-xs font-semibold text-muted bg-bg'
                    } else if (biddingClosed && !hasMyBid) {
                      label = 'Bidding Closed'
                      className = 'flex items-center gap-1 rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold text-muted bg-bg cursor-not-allowed opacity-70'
                      disabled = true
                    } else if (hasMyBid) {
                      label = 'View My Bid'
                      className = 'flex items-center gap-1 rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors'
                    }

                    if (disabled) {
                      return (
                        <button type="button" disabled className={className}>
                          {label}
                        </button>
                      )
                    }

                    return (
                      <Link href={`/contractor/browse/${project.id}`} className={className}>
                        {label} <ChevronRight className="w-3 h-3" />
                      </Link>
                    )
                  })()}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function InvitationsTab() {
  const { invitations, loading, error, decline, accept } = useContractorInvitations()

  const handleAccept = async (id: string) => {
    try {
      await accept(id)
      toast.success('Invitation accepted. Project is now in your dashboard.')
    } catch {
      toast.error('Failed to accept invitation')
    }
  }

  const handleDecline = async (id: string) => {
    try {
      await decline(id)
      toast.success('Invitation declined')
    } catch {
      toast.error('Failed to decline invitation')
    }
  }

  if (loading) return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl bg-border" />
      ))}
    </div>
  )

  if (error) return (
    <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-3 text-sm text-[#EF4444]">{error}</div>
  )

  if (invitations.length === 0) return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <p className="text-4xl mb-3"></p>
      <p className="font-syne text-lg font-semibold text-text">No pending invitations</p>
      <p className="mt-1 text-sm text-muted">Builders will invite you directly when they find your profile</p>
    </div>
  )

  return (
    <div className="space-y-3">
      {invitations.map((inv) => (
        <div key={inv.id} className="rounded-2xl border border-border/70 bg-card p-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-text">{inv.project_title}</h3>
              <p className="text-xs text-muted mt-0.5">
                From {inv.builder_name} · {inv.builder_city}
                <span className="mx-1.5 text-border">·</span>
                {new Date(inv.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </p>
            </div>
            <span className="text-sm font-semibold text-text flex-shrink-0">{formatINR(inv.project_amount)}</span>
          </div>

          {inv.message && (
            <p className="text-xs text-muted bg-bg rounded-lg px-3 py-2 mb-3 italic">&ldquo;{inv.message}&rdquo;</p>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleAccept(inv.id)}
              className="flex-1 rounded-xl border border-[rgba(34,197,94,0.45)] bg-[rgba(34,197,94,0.12)] py-2 text-center text-sm font-semibold text-[#22C55E] hover:bg-[rgba(34,197,94,0.2)] transition-colors"
            >
              Accept Invitation
            </button>
            <button
              onClick={() => handleDecline(inv.id)}
              className="rounded-xl border border-border/70 px-4 py-2 text-sm font-medium text-muted hover:text-text hover:border-border/80 transition-colors"
            >
              Decline
            </button>
            <Link
              href={inv.project_id ? `/contractor/projects/${inv.project_id}` : '/contractor/projects/invitations'}
              className="rounded-xl border border-primary/40 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10 transition-colors"
            >
              View
            </Link>
          </div>
        </div>
      ))}
    </div>
  )
}

function AppliedTab() {
  const { projects } = useContractorProjects()
  // We'll use real applications data from contractor projects (those are accepted ones)
  // For pending applications, we show a simplified view

  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <p className="text-4xl mb-3"></p>
      <p className="font-syne text-lg font-semibold text-text">Application Tracker</p>
      <p className="mt-1 text-sm text-muted">
        Projects you&apos;ve applied to will appear here.
      </p>
      {projects.length > 0 && (
        <div className="mt-6 w-full max-w-lg space-y-3">
          {projects.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-xl border border-border/70 bg-card px-4 py-3">
              <div>
                <p className="text-sm font-medium text-text">{p.title}</p>
                <p className="text-xs text-muted">{p.city}</p>
              </div>
              <span className="rounded-full bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)] px-2.5 py-1 text-xs font-semibold text-[#22C55E]">
                Accepted
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function BrowseProjectsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('Open Projects')

  return (
    <div className="page-content space-y-6">
      {/* Tabs */}
      <div className="border-b border-border/70">
        <div className="flex gap-0">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab ? 'text-text border-primary' : 'text-muted border-transparent hover:text-text/80'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'Open Projects' && <OpenProjectsTab />}
      {activeTab === 'My Invitations' && <InvitationsTab />}
      {activeTab === 'Applied' && <AppliedTab />}
    </div>
  )
}
