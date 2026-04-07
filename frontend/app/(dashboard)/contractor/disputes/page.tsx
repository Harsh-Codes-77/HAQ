'use client'

import { abbreviateAmount } from '@/lib/format'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, Gavel, Scale } from 'lucide-react'
import { gsap } from '@/lib/gsap'
import { useDisputeCounts } from '@/hooks/useDisputeCounts'
import { useDisputes, type DisputeItem } from '@/hooks/useDisputes'

type SortType = 'newest' | 'oldest' | 'urgent'

const DISPUTE_STATUSES = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'escalated', label: 'Escalated' },
] as const

const getStatusBadgeClass = (status: string) => {
  switch (status) {
    case 'open':
      return 'bg-red/15 text-red border-red/30'
    case 'under_review':
      return 'bg-primary/15 text-primary border-primary/30'
    case 'resolved_builder':
    case 'resolved_contractor':
      return 'bg-green/15 text-green border-green/30'
    case 'escalated':
      return 'bg-violet-500/15 text-violet-300 border-violet-500/30'
    case 'withdrawn':
      return 'bg-slate-500/15 text-slate-300 border-slate-500/30'
    default:
      return 'bg-card text-muted border-border'
  }
}

const getRelativeTime = (iso: string) => {
  const ms = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(ms / (1000 * 60))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

const truncate = (text: string, max = 180) => {
  if (!text) return ''
  if (text.length <= max) return text
  return `${text.slice(0, max).trimEnd()}...`
}

export default function ContractorDisputesPage() {
  const searchParams = useSearchParams()
  const containerRef = useRef<HTMLDivElement>(null)

  const initialProject = searchParams.get('project') || 'all'

  const [status, setStatus] = useState('all')
  const [projectId, setProjectId] = useState(initialProject)
  const [sort, setSort] = useState<SortType>('newest')
  const [page, setPage] = useState(1)

  const { counts } = useDisputeCounts(true)
  const { disputes, projects, total, totalPages, loading, error } = useDisputes({
    status,
    project_id: projectId,
    sort,
    page,
    limit: 10,
  })

  useEffect(() => {
    if (loading) return
    gsap.from('.dispute-card', { y: 14, opacity: 0, stagger: 0.05, duration: 0.3, ease: 'power2.out' })
  }, [loading, disputes])

  const resolvedCount = useMemo(() => counts.resolved || 0, [counts.resolved])

  return (
    <div ref={containerRef} className="space-y-5 pb-10">
      <section className="rounded-xl border border-border/70 bg-card p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-primary/80">Contractor Panel</p>
            <h1 className="font-syne text-3xl font-bold text-text">Dispute Center</h1>
            <p className="mt-1 text-sm text-muted">Track raised disputes and respond with evidence before admin adjudication.</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border/70 bg-surface p-4">
            <p className="text-xs text-muted uppercase tracking-wider">Open</p>
            <p className="mt-2 font-syne text-2xl font-bold text-red">{counts.open}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-surface p-4">
            <p className="text-xs text-muted uppercase tracking-wider">Under Review</p>
            <p className="mt-2 font-syne text-2xl font-bold text-primary">{counts.under_review}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-surface p-4">
            <p className="text-xs text-muted uppercase tracking-wider">Resolved</p>
            <p className="mt-2 font-syne text-2xl font-bold text-green">{resolvedCount}</p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border/70 bg-card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-lg border border-border/70 bg-surface px-3 text-sm text-text"
          >
            {DISPUTE_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>

          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-lg border border-border/70 bg-surface px-3 text-sm text-text"
          >
            <option value="all">All Projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.title}</option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as SortType)
              setPage(1)
            }}
            className="h-10 rounded-lg border border-border/70 bg-surface px-3 text-sm text-text"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="urgent">Most urgent</option>
          </select>

          <div className="flex items-center justify-end text-xs text-muted">
            {total} dispute{total === 1 ? '' : 's'}
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red/30 bg-red/10 p-3 text-sm text-red"> {error}</div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-border/70 bg-card" />
          ))}
        </div>
      ) : disputes.length === 0 ? (
        <div className="rounded-xl border border-border/70 bg-card p-8 text-center">
          <Scale className="mx-auto h-10 w-10 text-muted/40" />
          <p className="mt-3 font-syne text-xl font-semibold text-text">No disputes in this view</p>
          <p className="mt-1 text-sm text-muted">Try adjusting your filters to see older cases.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {disputes.map((dispute: DisputeItem) => (
            <article key={dispute.id} className="dispute-card rounded-xl border border-border/70 bg-card p-4 hover:border-primary/30 transition-colors">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(dispute.status)}`}>
                      {dispute.status.replaceAll('_', ' ')}
                    </span>
                    <span className="text-xs text-muted">#{dispute.short_id}</span>
                  </div>

                  <h3 className="mt-2 font-syne text-lg font-bold text-text">{dispute.project_title}</h3>
                  <p className="mt-1 text-xs text-muted">
                    {dispute.milestone_title ? `${dispute.milestone_title}` : 'No milestone selected'}
                    {dispute.milestone_amount ? ` • ${abbreviateAmount(Number(dispute.milestone_amount))}` : ''}
                  </p>
                  <p className="mt-2 text-sm text-text/90">{truncate(dispute.description)}</p>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <span className="text-xs text-muted">{getRelativeTime(dispute.created_at)}</span>
                  <Link
                    href={`/contractor/disputes/${dispute.id}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-[#0B0F14] hover:bg-primary/90"
                  >
                    <Gavel className="h-4 w-4" /> Open Thread
                  </Link>
                </div>
              </div>

              {dispute.status === 'open' && (
                <div className="mt-3 rounded-lg border border-red/30 bg-red/10 p-2 text-xs text-red inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" /> Respond quickly to avoid escalation.
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            className="h-9 rounded-lg border border-border/70 px-3 text-sm text-muted disabled:opacity-40"
          >
            Prev
          </button>
          <span className="text-xs text-muted">Page {page} of {totalPages}</span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            className="h-9 rounded-lg border border-border/70 px-3 text-sm text-muted disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
