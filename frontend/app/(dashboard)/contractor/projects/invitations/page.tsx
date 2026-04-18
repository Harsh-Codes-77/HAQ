'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Filter,
  IndianRupee,
  MapPin,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react'
import { abbreviateAmount } from '@/lib/format'
import { type Invitation, useContractorInvitations } from '@/hooks/useContractorInvitations'

type SortBy = 'newest' | 'oldest' | 'amount_high' | 'amount_low'

type PendingAction = {
  id: string
  type: 'accept' | 'decline'
} | null

const projectTypeLabels: Record<string, string> = {
  residential: 'Residential',
  commercial: 'Commercial',
  industrial: 'Industrial',
  renovation: 'Renovation',
}

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const normalize = (value?: string | null) => String(value || '').trim().toLowerCase()

const toTime = (input?: string | null) => {
  if (!input) return 0
  const parsed = new Date(input).getTime()
  return Number.isFinite(parsed) ? parsed : 0
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error && typeof error === 'object') {
    const parsed = error as {
      message?: string
      response?: {
        data?: {
          error?: string
        }
      }
    }
    return parsed.response?.data?.error || parsed.message || fallback
  }

  return fallback
}

const getInvitationAgeLabel = (createdAt?: string) => {
  const created = toTime(createdAt)
  if (!created) return 'Date unknown'

  const diff = Date.now() - created
  const days = Math.floor(diff / (1000 * 60 * 60 * 24))

  if (days <= 0) return 'Today'
  if (days === 1) return '1 day ago'
  if (days < 30) return `${days} days ago`

  return new Date(created).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

const invitationMatches = (
  invitation: Invitation,
  query: string,
  cityFilter: string,
  typeFilter: string,
) => {
  const normalizedQuery = normalize(query)

  const matchesQuery =
    normalizedQuery.length === 0 ||
    normalize(invitation.project_title).includes(normalizedQuery) ||
    normalize(invitation.builder_name).includes(normalizedQuery) ||
    normalize(invitation.builder_city).includes(normalizedQuery) ||
    normalize(invitation.project_city).includes(normalizedQuery)

  const matchesCity = cityFilter === 'all' || normalize(invitation.project_city) === normalize(cityFilter)
  const matchesType = typeFilter === 'all' || normalize(invitation.project_type) === normalize(typeFilter)

  return matchesQuery && matchesCity && matchesType
}

export default function ContractorInvitationsPage() {
  const { invitations, loading, error, retry, accept, decline } = useContractorInvitations()

  const [query, setQuery] = useState('')
  const [cityFilter, setCityFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState<SortBy>('newest')
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [refreshing, setRefreshing] = useState(false)

  const cityOptions = useMemo(() => {
    return Array.from(new Set(invitations.map((item) => String(item.project_city || '').trim()).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b),
    )
  }, [invitations])

  const typeOptions = useMemo(() => {
    return Array.from(new Set(invitations.map((item) => String(item.project_type || '').trim()).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b),
    )
  }, [invitations])

  const summary = useMemo(() => {
    const totalValue = invitations.reduce((sum, item) => sum + Number(item.project_amount || 0), 0)
    const invitedInLastWeek = invitations.filter((item) => {
      const created = toTime(item.created_at)
      if (!created) return false
      return Date.now() - created <= 7 * 24 * 60 * 60 * 1000
    }).length
    const uniqueBuilders = new Set(invitations.map((item) => normalize(item.builder_name)).filter(Boolean)).size

    return {
      pendingCount: invitations.length,
      totalValue,
      invitedInLastWeek,
      uniqueBuilders,
    }
  }, [invitations])

  const filteredInvitations = useMemo(() => {
    const next = invitations.filter((invitation) => invitationMatches(invitation, query, cityFilter, typeFilter))

    next.sort((a, b) => {
      const aCreated = toTime(a.created_at)
      const bCreated = toTime(b.created_at)
      const aAmount = Number(a.project_amount || 0)
      const bAmount = Number(b.project_amount || 0)

      if (sortBy === 'oldest') return aCreated - bCreated
      if (sortBy === 'amount_high') return bAmount - aAmount
      if (sortBy === 'amount_low') return aAmount - bAmount
      return bCreated - aCreated
    })

    return next
  }, [invitations, query, cityFilter, typeFilter, sortBy])

  const hasFilters = query.trim() || cityFilter !== 'all' || typeFilter !== 'all'

  const clearFilters = () => {
    setQuery('')
    setCityFilter('all')
    setTypeFilter('all')
    setSortBy('newest')
  }

  const refreshInvitations = async () => {
    setRefreshing(true)
    try {
      const success = await retry()
      if (success) {
        toast.success('Invitations refreshed')
      } else {
        toast.error('Failed to refresh invitations')
      }
    } catch {
      toast.error('Failed to refresh invitations')
    } finally {
      setRefreshing(false)
    }
  }

  const onAccept = async (id: string) => {
    if (pendingAction) return

    setPendingAction({ id, type: 'accept' })
    try {
      await accept(id)
      toast.success('Invitation accepted. Project moved to your active work.')
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to accept invitation'))
    } finally {
      setPendingAction(null)
    }
  }

  const onDecline = async (id: string) => {
    if (pendingAction) return

    setPendingAction({ id, type: 'decline' })
    try {
      await decline(id)
      toast.success('Invitation declined')
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to decline invitation'))
    } finally {
      setPendingAction(null)
    }
  }

  return (
    <div className="page-content space-y-6">
      <section className="rounded-2xl border border-border/70 bg-surface p-4 md:p-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Pending</p>
            <p className="mt-2 font-syne text-3xl font-bold text-text">{summary.pendingCount}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Total Value</p>
            <p className="mt-2 font-syne text-2xl font-bold text-text">{formatINR(summary.totalValue)}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Last 7 Days</p>
            <p className="mt-2 font-syne text-3xl font-bold text-text">{summary.invitedInLastWeek}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Builders</p>
            <p className="mt-2 font-syne text-3xl font-bold text-text">{summary.uniqueBuilders}</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-surface p-4 md:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search project, builder, or city"
              className="w-full rounded-xl border border-border/70 bg-card py-2.5 pl-9 pr-4 text-sm text-text placeholder:text-muted focus:border-primary/40 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshInvitations}
              disabled={loading || refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-border/70 px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-text disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              href="/contractor/browse"
              className="inline-flex items-center gap-2 rounded-xl border border-primary/40 px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
            >
              Browse Projects
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2 text-sm text-muted">
            <Filter className="h-4 w-4" />
            Filters
          </div>

          <select
            value={cityFilter}
            onChange={(event) => setCityFilter(event.target.value)}
            className="rounded-xl border border-border/70 bg-card px-3 py-2 text-sm text-text focus:border-primary/40 focus:outline-none"
          >
            <option value="all">All Cities</option>
            {cityOptions.map((cityName) => (
              <option key={cityName} value={cityName}>
                {cityName}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            className="rounded-xl border border-border/70 bg-card px-3 py-2 text-sm text-text focus:border-primary/40 focus:outline-none"
          >
            <option value="all">All Project Types</option>
            {typeOptions.map((typeName) => (
              <option key={typeName} value={typeName}>
                {projectTypeLabels[typeName] || typeName}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortBy)}
            className="rounded-xl border border-border/70 bg-card px-3 py-2 text-sm text-text focus:border-primary/40 focus:outline-none"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="amount_high">Amount: High to Low</option>
            <option value="amount_low">Amount: Low to High</option>
          </select>

          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-xl border border-border/70 px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-text"
            >
              Clear Filters
            </button>
          ) : null}
        </div>
      </section>

      {error ? (
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={refreshInvitations}
            className="mt-3 rounded-lg border border-[rgba(239,68,68,0.45)] px-3 py-1.5 text-xs font-semibold text-[#EF4444]"
          >
            Retry
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="rounded-2xl border border-border/70 bg-card p-5">
              <div className="h-4 w-44 animate-pulse rounded bg-border" />
              <div className="mt-3 h-3 w-60 animate-pulse rounded bg-border" />
              <div className="mt-4 h-16 animate-pulse rounded bg-border" />
            </div>
          ))}
        </div>
      ) : invitations.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border/70 bg-surface px-5 py-16 text-center">
          <p className="font-syne text-2xl font-semibold text-text">No pending invitations</p>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Builders can invite you directly for private or invite-only projects. Keep your profile complete to receive more invites.
          </p>
          <Link
            href="/contractor/browse"
            className="mt-5 rounded-xl border border-primary/40 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
          >
            Browse Open Projects
          </Link>
        </div>
      ) : filteredInvitations.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border/70 bg-surface px-5 py-16 text-center">
          <p className="font-syne text-xl font-semibold text-text">No invitations match these filters</p>
          <p className="mt-1 text-sm text-muted">Try a different city, type, or search term.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-xl border border-border/70 px-4 py-2 text-sm font-medium text-muted transition-colors hover:text-text"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredInvitations.map((invitation) => {
            const isBusy = pendingAction?.id === invitation.id
            const invitationDate = toTime(invitation.created_at)

            return (
              <article
                key={invitation.id}
                className="rounded-2xl border border-border/70 bg-card p-5 transition-colors hover:border-border"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.12em]">
                      <span className="rounded-full border border-primary/35 bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                        {projectTypeLabels[String(invitation.project_type || '').toLowerCase()] || invitation.project_type || 'General'}
                      </span>
                      <span className="rounded-full border border-border/70 bg-bg px-2 py-0.5 text-muted">
                        Invited {getInvitationAgeLabel(invitation.created_at)}
                      </span>
                    </div>

                    <h2 className="font-syne text-xl font-bold text-text">{invitation.project_title}</h2>

                    <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
                      <Building2 className="h-4 w-4" />
                      <span>From {invitation.builder_name}</span>
                      {invitation.builder_city ? <span>({invitation.builder_city})</span> : null}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-surface px-4 py-3 text-right">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-muted">Project Value</p>
                    <p className="mt-1 flex items-center justify-end gap-1 font-syne text-2xl font-bold text-text">
                      <IndianRupee className="h-5 w-5" />
                      {formatINR(invitation.project_amount)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2 text-sm text-muted md:grid-cols-2">
                  <div className="inline-flex items-center gap-2 rounded-lg border border-border/70 bg-surface px-3 py-2">
                    <MapPin className="h-4 w-4" />
                    {invitation.project_city || 'City not specified'}
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-lg border border-border/70 bg-surface px-3 py-2">
                    <CalendarDays className="h-4 w-4" />
                    {invitationDate
                      ? new Date(invitationDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : 'Date not available'}
                  </div>
                </div>

                {invitation.message ? (
                  <div className="mt-4 rounded-lg border border-border/70 bg-surface px-3 py-2">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-muted">Builder Message</p>
                    <p className="mt-1 text-sm text-text">{invitation.message}</p>
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAccept(invitation.id)}
                    disabled={Boolean(pendingAction)}
                    className="inline-flex min-w-[170px] items-center justify-center gap-2 rounded-xl border border-[rgba(34,197,94,0.45)] bg-[rgba(34,197,94,0.12)] px-4 py-2 text-sm font-semibold text-[#22C55E] transition-colors hover:bg-[rgba(34,197,94,0.2)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isBusy && pendingAction?.type === 'accept' ? 'Accepting...' : 'Accept Invitation'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDecline(invitation.id)}
                    disabled={Boolean(pendingAction)}
                    className="inline-flex min-w-[120px] items-center justify-center gap-2 rounded-xl border border-[rgba(239,68,68,0.4)] px-4 py-2 text-sm font-semibold text-[#EF4444] transition-colors hover:bg-[rgba(239,68,68,0.1)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <XCircle className="h-4 w-4" />
                    {isBusy && pendingAction?.type === 'decline' ? 'Declining...' : 'Decline'}
                  </button>

                  <Link
                    href={invitation.project_id ? `/contractor/projects/${invitation.project_id}` : '/contractor/projects/invitations'}
                    className="inline-flex min-w-[120px] items-center justify-center rounded-xl border border-primary/40 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
                  >
                    View Project
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
