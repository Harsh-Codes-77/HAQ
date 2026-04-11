'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import {
  BriefcaseBusiness,
  ChevronRight,
  Loader2,
  MapPin,
  MessageSquare,
  PencilLine,
  Trash2,
  Trophy,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { gsap } from '@/lib/gsap'
import { useMyBids } from '@/hooks/useMyBids'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount } from '@/lib/format'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

type FilterStatus = 'all' | 'active' | 'accepted' | 'rejected' | 'withdrawn'

const FILTERS: Array<{ value: FilterStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'accepted', label: 'Won' },
  { value: 'rejected', label: 'Not Selected' },
  { value: 'withdrawn', label: 'Withdrawn' },
]

const statusAccent: Record<string, string> = {
  active: 'bg-primary',
  accepted: 'bg-[#22C55E]',
  rejected: 'bg-[#6B7280]',
  withdrawn: 'bg-[#6B7280]',
  expired: 'bg-[#6B7280]',
}

const statusBadge: Record<string, string> = {
  active: 'border-primary/40 bg-primary/10 text-primary',
  accepted: 'border-[rgba(34,197,94,0.5)] bg-[rgba(34,197,94,0.12)] text-[#22C55E]',
  rejected: 'border-border/70 bg-bg text-muted',
  withdrawn: 'border-border/70 bg-bg text-muted',
  expired: 'border-border/70 bg-bg text-muted',
}

const prettyStatus = (status: string) => {
  switch (status) {
    case 'accepted':
      return 'Won'
    case 'rejected':
      return 'Not Selected'
    case 'withdrawn':
      return 'Withdrawn'
    case 'expired':
      return 'Expired'
    default:
      return 'Active'
  }
}

const ageLabel = (isoDate: string) => {
  const date = new Date(isoDate)
  if (!Number.isFinite(date.getTime())) return 'Recently'

  const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24))
  if (diffDays <= 0) return 'Today'
  if (diffDays === 1) return '1 day ago'
  return `${diffDays} days ago`
}

export default function ContractorMyBidsPage() {
  const { user } = useUser()
  const [activeFilter, setActiveFilter] = useState<FilterStatus>('all')
  const [editingBidId, setEditingBidId] = useState<string | null>(null)
  const [messageDraft, setMessageDraft] = useState('')
  const [savingBidId, setSavingBidId] = useState<string | null>(null)
  const [withdrawingBidId, setWithdrawingBidId] = useState<string | null>(null)

  const listQuery = useMyBids({ status: activeFilter, page: 1, limit: 50 })
  const statsQuery = useMyBids({ status: 'all', page: 1, limit: 200 })

  useEffect(() => {
    if (listQuery.loading || listQuery.bids.length === 0) return

    gsap.from('.bid-card', {
      y: 20,
      opacity: 0,
      stagger: 0.08,
      duration: 0.4,
      ease: 'power2.out',
      clearProps: 'opacity,transform',
    })
  }, [listQuery.bids, listQuery.loading])

  const dashboardStats = useMemo(() => {
    const bids = statsQuery.bids || []
    const active = bids.filter((bid) => bid.status === 'active').length
    const won = bids.filter((bid) => bid.status === 'accepted').length
    const rejected = bids.filter((bid) => bid.status === 'rejected').length
    const withdrawn = bids.filter((bid) => bid.status === 'withdrawn').length
    const winRate = won + rejected > 0 ? Math.round((won / (won + rejected)) * 100) : 0
    return { active, won, rejected, withdrawn, winRate }
  }, [statsQuery.bids])

  const openUpdateForm = async (bidId: string) => {
    if (!user?.id) return

    try {
      const response = await api.get(`/api/bids/${bidId}`, {
        headers: authHeaders(user.id),
      })
      setEditingBidId(bidId)
      setMessageDraft(String(response.data?.cover_message || ''))
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to load bid message')
    }
  }

  const saveUpdatedMessage = async (bidId: string) => {
    if (!user?.id || savingBidId === bidId) return

    if (messageDraft.trim().length < 100) {
      toast.error('Cover message must be at least 100 characters')
      return
    }

    setSavingBidId(bidId)
    try {
      await api.put(
        `/api/bids/${bidId}/update`,
        { cover_message: messageDraft.trim() },
        { headers: authHeaders(user.id) },
      )

      toast.success('Bid message updated')
      setEditingBidId(null)
      await Promise.all([listQuery.refetch(), statsQuery.refetch()])
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to update bid message')
    } finally {
      setSavingBidId(null)
    }
  }

  const withdrawBid = async (bidId: string) => {
    if (!user?.id || withdrawingBidId === bidId) return

    const confirmed = window.confirm('Withdrawing a bid is permanent. You cannot re-bid after withdrawal. Continue?')
    if (!confirmed) return

    setWithdrawingBidId(bidId)
    try {
      await api.put(`/api/bids/${bidId}/withdraw`, {}, { headers: authHeaders(user.id) })
      toast.success('Bid withdrawn')
      await Promise.all([listQuery.refetch(), statsQuery.refetch()])
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to withdraw bid')
    } finally {
      setWithdrawingBidId(null)
    }
  }

  if (listQuery.loading && listQuery.bids.length === 0) {
    return (
      <div className="page-content flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="page-content space-y-6 pb-10">
      <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-border/70 bg-card p-4">
          <p className="text-xs uppercase tracking-[0.14em] text-muted">Active Bids</p>
          <p className="mt-1 text-2xl font-bold text-primary">{dashboardStats.active}</p>
        </div>
        <div className="rounded-2xl border border-border/70 bg-card p-4">
          <p className="text-xs uppercase tracking-[0.14em] text-muted">Won</p>
          <p className="mt-1 text-2xl font-bold text-[#22C55E]">{dashboardStats.won}</p>
        </div>
        <div className="rounded-2xl border border-border/70 bg-card p-4">
          <p className="text-xs uppercase tracking-[0.14em] text-muted">Not Selected</p>
          <p className="mt-1 text-2xl font-bold text-muted">{dashboardStats.rejected}</p>
        </div>
        <div className="rounded-2xl border border-border/70 bg-card p-4">
          <p className="text-xs uppercase tracking-[0.14em] text-muted">Win Rate</p>
          <p className="mt-1 text-2xl font-bold text-amber-300">{dashboardStats.winRate}%</p>
        </div>
      </section>

      <section className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => setActiveFilter(filter.value)}
            className={`rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
              activeFilter === filter.value
                ? 'border-primary/40 bg-primary/12 text-primary'
                : 'border-border/70 bg-card text-muted hover:text-text'
            }`}
          >
            {filter.value === 'accepted' ? `${filter.label} 🏆` : filter.label}
          </button>
        ))}
      </section>

      {listQuery.error ? (
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-3 text-sm text-[#EF4444]">
          {listQuery.error}
        </div>
      ) : null}

      {listQuery.bids.length === 0 ? (
        <section className="rounded-2xl border border-border/70 bg-card p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-primary/35 bg-primary/10">
            <BriefcaseBusiness className="h-7 w-7 text-primary" />
          </div>
          <h3 className="mt-4 font-syne text-xl font-bold text-text">No bids yet</h3>
          <p className="mt-2 text-sm text-muted">Browse open projects and submit your first bid to get started.</p>
          <Link href="/contractor/browse" className="btn-primary mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm">
            Browse Projects <ChevronRight className="h-4 w-4" />
          </Link>
        </section>
      ) : (
        <section className="space-y-4">
          {listQuery.bids.map((bid) => {
            const project = (bid as any).project || {}
            const projectId = project.id || (bid as any).project_id
            const projectType = bid.project_type || project.project_type || 'project'
            const projectCity = bid.project_city || project.city || 'Unknown city'
            const projectBudget = Number(bid.project_budget || project.total_amount || 0)
            const lowestBid = Number(bid.lowest_competing_bid || project.lowest_bid || 0)
            const totalCompeting = Number(bid.total_competing_bids || project.total_bids || 0)
            const bidAmount = Number(bid.bid_amount || 0)
            const budgetDeltaPercent = projectBudget > 0 ? ((projectBudget - bidAmount) / projectBudget) * 100 : 0

            return (
              <article key={bid.id} className="bid-card relative overflow-hidden rounded-2xl border border-border/70 bg-card">
                <span className={`absolute inset-y-0 left-0 w-[3px] ${statusAccent[bid.status] || 'bg-border'}`} />

                <div className="space-y-4 p-5 pl-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${statusBadge[bid.status] || 'border-border/70 bg-bg text-muted'}`}>
                        {prettyStatus(String(bid.status || 'active'))}
                      </span>
                      <span className="text-xs text-muted">{ageLabel(String(bid.created_at || ''))}</span>
                    </div>

                    {projectId ? (
                      <Link href={`/contractor/browse/${projectId}`} className="text-xs font-semibold text-primary hover:text-primary-dark">
                        View Project →
                      </Link>
                    ) : null}
                  </div>

                  <div>
                    <h3 className="font-syne text-base font-bold text-text">{bid.project_title || project.title || 'Project'}</h3>
                    <p className="mt-1 text-xs text-muted inline-flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{projectCity}</span>
                      <span>•</span>
                      <span>{String(projectType)}</span>
                      <span>•</span>
                      <span>Builder budget: {formatINR(projectBudget)}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 border-t border-border/70 pt-3 text-xs md:grid-cols-3">
                    <div>
                      <p className="uppercase tracking-[0.14em] text-muted">Your Bid</p>
                      <p className="mt-1 text-lg font-bold text-primary">{formatINR(bidAmount)}</p>
                      <p className={budgetDeltaPercent >= 0 ? 'text-[#22C55E]' : 'text-amber-300'}>
                        {Math.abs(budgetDeltaPercent).toFixed(1)}% {budgetDeltaPercent >= 0 ? 'below budget' : 'above budget'}
                      </p>
                    </div>

                    <div>
                      <p className="uppercase tracking-[0.14em] text-muted">Competing Bids</p>
                      <p className="mt-1 text-sm font-semibold text-text">{totalCompeting} total</p>
                      <p className="text-muted">Lowest: {lowestBid > 0 ? formatINR(lowestBid) : 'No bids yet'}</p>
                      <p className="mt-1 text-[11px] text-muted">{bid.is_lowest_bid ? '🏆 Lowest bid!' : 'Not lowest'}</p>
                    </div>

                    <div>
                      <p className="uppercase tracking-[0.14em] text-muted">Status</p>
                      <p className="mt-1 text-sm font-semibold text-text">{prettyStatus(String(bid.status || 'active'))}</p>
                      <p className="text-muted text-[11px]">
                        {bid.status === 'active'
                          ? 'Bidding open'
                          : bid.status === 'accepted'
                            ? 'You won!'
                            : bid.status === 'rejected'
                              ? 'Not selected'
                              : bid.status === 'withdrawn'
                                ? 'Bid withdrawn'
                                : 'Closed'}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-border/70 pt-3 text-xs text-muted">
                    Proposed: {bid.proposed_duration_days} days • Submitted: {ageLabel(String(bid.created_at || ''))}
                  </div>

                  {editingBidId === bid.id ? (
                    <div className="rounded-xl border border-border/70 bg-bg p-3">
                      <label className="text-xs uppercase tracking-[0.14em] text-muted">Update Message</label>
                      <textarea
                        rows={5}
                        value={messageDraft}
                        onChange={(event) => setMessageDraft(event.target.value)}
                        className="mt-2 w-full rounded-lg border border-border/70 bg-card px-3 py-2 text-sm text-text outline-none focus:border-primary/50"
                      />
                      <p className={`mt-2 text-xs ${messageDraft.trim().length < 100 ? 'text-[#EF4444]' : 'text-muted'}`}>
                        {messageDraft.trim().length}/100 minimum
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveUpdatedMessage(String(bid.id))}
                          disabled={savingBidId === bid.id}
                          className="btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs disabled:opacity-60"
                        >
                          {savingBidId === bid.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PencilLine className="h-3.5 w-3.5" />}
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingBidId(null)}
                          className="rounded-xl border border-border/70 px-3 py-2 text-xs font-semibold text-muted hover:text-text"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                    {bid.status === 'active' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openUpdateForm(String(bid.id))}
                          className="rounded-xl border border-border/70 px-3 py-2 text-xs font-semibold text-muted hover:text-text"
                        >
                          Update Message
                        </button>
                        <button
                          type="button"
                          onClick={() => withdrawBid(String(bid.id))}
                          disabled={withdrawingBidId === bid.id}
                          className="inline-flex items-center gap-1 rounded-xl border border-red/40 px-3 py-2 text-xs font-semibold text-red hover:bg-red/10 disabled:opacity-60"
                        >
                          {withdrawingBidId === bid.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                          Withdraw
                        </button>
                        <Link
                          href={projectId ? `/contractor/browse/${projectId}` : '/contractor/browse'}
                          className="inline-flex items-center gap-1 rounded-xl border border-border/70 px-3 py-2 text-xs font-semibold text-muted hover:text-text"
                        >
                          <MessageSquare className="h-3.5 w-3.5" /> Message Builder
                        </Link>
                      </>
                    ) : bid.status === 'accepted' ? (
                      <Link href="/contractor/active-projects" className="btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs">
                        <Trophy className="h-3.5 w-3.5" /> View Project
                      </Link>
                    ) : bid.status === 'rejected' ? (
                      <Link
                        href={`/contractor/browse?type=${encodeURIComponent(String(projectType))}&city=${encodeURIComponent(String(projectCity))}`}
                        className="rounded-xl border border-border/70 px-3 py-2 text-xs font-semibold text-muted hover:text-text"
                      >
                        Find Similar Projects
                      </Link>
                    ) : null}
                  </div>
                </div>
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}
