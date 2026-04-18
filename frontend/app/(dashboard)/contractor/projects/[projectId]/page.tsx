'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  Clock3,
  IndianRupee,
  Loader2,
  MapPin,
} from 'lucide-react'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount } from '@/lib/format'

type AccessSource = 'assigned' | 'invited'

type MilestoneItem = {
  id: string
  title: string
  description?: string | null
  amount: number
  status: string
  sequence_order: number
  deadline?: string | null
  submitted_at?: string | null
  paid_at?: string | null
  rejection_reason?: string | null
}

type ContractorProjectDetail = {
  id: string
  title: string
  description?: string | null
  city?: string | null
  state?: string | null
  project_type?: string | null
  status: string
  total_amount: number
  start_date?: string | null
  end_date?: string | null
  escrow_amount: number
  builder_name: string
  builder_city?: string | null
  total_milestones: number
  completed_milestones: number
  submitted_milestones: number
  rejected_milestones: number
  pending_milestones: number
  total_milestone_value: number
  paid_value: number
  pending_value: number
  milestones: MilestoneItem[]
  next_milestone: {
    id: string
    title: string
    amount: number
    deadline?: string | null
    days_remaining?: number | null
    status: string
  } | null
  access_source: AccessSource
  invitation_status?: string | null
}

type ApiError = {
  response?: {
    data?: {
      error?: string
    }
  }
  message?: string
}

const statusStyles: Record<string, string> = {
  open: 'text-muted bg-surface border border-border/70',
  funded: 'text-[#3FB950] bg-[rgba(63,185,80,0.12)] border border-[rgba(63,185,80,0.35)]',
  in_progress: 'text-[#F5A623] bg-[rgba(245,166,35,0.12)] border border-[rgba(245,166,35,0.35)]',
  completed: 'text-[#22C55E] bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)]',
  disputed: 'text-[#EF4444] bg-[rgba(239,68,68,0.12)] border border-[rgba(239,68,68,0.3)]',
}

const milestoneStatusStyles: Record<string, string> = {
  pending: 'border-border/70 text-muted bg-bg',
  submitted: 'border-blue-400/40 text-blue-300 bg-blue-500/10',
  paid: 'border-[rgba(34,197,94,0.4)] text-[#22C55E] bg-[rgba(34,197,94,0.1)]',
  rejected: 'border-[rgba(239,68,68,0.4)] text-[#EF4444] bg-[rgba(239,68,68,0.1)]',
}

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const formatDate = (input?: string | null) => {
  if (!input) return 'Not set'
  const parsed = new Date(input)
  if (!Number.isFinite(parsed.getTime())) return 'Not set'
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error && typeof error === 'object') {
    const payload = error as ApiError
    return payload.response?.data?.error || payload.message || fallback
  }
  return fallback
}

export default function ContractorProjectDetailPage() {
  const { user } = useUser()
  const params = useParams<{ projectId: string }>()
  const projectId = String(params?.projectId || '')

  const [project, setProject] = useState<ContractorProjectDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadProject = useCallback(async () => {
    if (!user?.id || !projectId) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const response = await api.get<ContractorProjectDetail>(`/contractor/projects/${projectId}`, {
        headers: authHeaders(user.id),
      })
      setProject(response.data)
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Project not found'))
      setProject(null)
    } finally {
      setLoading(false)
    }
  }, [projectId, user?.id])

  useEffect(() => {
    void loadProject()
  }, [loadProject])

  const progress = useMemo(() => {
    if (!project || project.total_milestones <= 0) return 0
    return Math.round((project.completed_milestones / project.total_milestones) * 100)
  }, [project])

  const backHref = project?.access_source === 'invited' ? '/contractor/projects/invitations' : '/contractor/active-projects'
  const backLabel = project?.access_source === 'invited' ? 'Back to Invitations' : 'Back to Active Projects'

  if (loading) {
    return (
      <div className="page-content flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!project) {
    return (
      <div className="page-content space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-sm text-[#EF4444]">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          <span>{error || 'Project not found'}</span>
        </div>
        <Link href="/contractor/projects/invitations" className="inline-flex items-center gap-2 text-sm text-muted hover:text-text">
          <ArrowLeft className="h-4 w-4" /> Back to Invitations
        </Link>
      </div>
    )
  }

  return (
    <div className="page-content space-y-6 pb-8">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={backHref} className="inline-flex items-center gap-2 text-sm text-muted hover:text-text">
          <ArrowLeft className="h-4 w-4" /> {backLabel}
        </Link>
        <span className="text-border">/</span>
        <Link href="/contractor/projects/invitations" className="text-sm text-muted hover:text-text">
          Invitations
        </Link>
      </div>

      <section className="overflow-hidden rounded-2xl border border-border/70 bg-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[project.status] || 'text-muted border border-border/70'}`}>
                {String(project.status || '').replaceAll('_', ' ') || 'status unknown'}
              </span>
              {project.access_source === 'invited' ? (
                <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                  Invitation View
                </span>
              ) : null}
            </div>

            <h1 className="font-syne text-2xl font-bold text-text break-words [overflow-wrap:anywhere]">{project.title}</h1>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
              <span className="inline-flex min-w-0 items-center gap-1 break-words [overflow-wrap:anywhere]"><Building2 className="h-3 w-3 shrink-0" /> {project.builder_name}</span>
              {project.builder_city ? (
                <span className="inline-flex min-w-0 items-center gap-1 break-words [overflow-wrap:anywhere]"><MapPin className="h-3 w-3 shrink-0" /> {project.builder_city}</span>
              ) : null}
              <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" /> {formatDate(project.start_date)} - {formatDate(project.end_date)}</span>
            </div>

            {project.description ? <p className="mt-4 text-sm leading-relaxed text-muted break-words [overflow-wrap:anywhere]">{project.description}</p> : null}
          </div>

          <div className="shrink-0 rounded-xl border border-border/70 bg-surface px-4 py-3 text-right">
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted">Contract Value</p>
            <p className="mt-1 flex items-center justify-end gap-1 font-syne text-2xl font-bold text-text">
              <IndianRupee className="h-5 w-5" />
              {formatINR(project.total_amount)}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-surface p-4 md:p-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Progress</p>
            <p className="mt-2 font-syne text-3xl font-bold text-text">{progress}%</p>
            <p className="mt-1 text-xs text-muted">{project.completed_milestones}/{project.total_milestones} paid</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Paid</p>
            <p className="mt-2 font-syne text-2xl font-bold text-[#22C55E]">{formatINR(project.paid_value)}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Pending</p>
            <p className="mt-2 font-syne text-2xl font-bold text-amber-400">{formatINR(project.pending_value)}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Submitted</p>
            <p className="mt-2 font-syne text-3xl font-bold text-text">{project.submitted_milestones}</p>
          </div>
        </div>
      </section>

      {project.next_milestone ? (
        <section className="overflow-hidden rounded-2xl border border-border/70 bg-card p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.14em] text-muted">Next Milestone</p>
              <h2 className="mt-1 text-lg font-semibold text-text break-words [overflow-wrap:anywhere]">{project.next_milestone.title}</h2>
              <p className="mt-1 text-sm text-muted break-words [overflow-wrap:anywhere]">
                Amount: {formatINR(project.next_milestone.amount)}
                {project.next_milestone.deadline ? ` · Deadline: ${formatDate(project.next_milestone.deadline)}` : ''}
              </p>
              {project.next_milestone.days_remaining != null ? (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted">
                  <Clock3 className="h-3.5 w-3.5" />
                  {project.next_milestone.days_remaining < 0
                    ? `Overdue by ${Math.abs(project.next_milestone.days_remaining)} day(s)`
                    : `${project.next_milestone.days_remaining} day(s) remaining`}
                </p>
              ) : null}
            </div>

            {project.access_source === 'assigned' && ['pending', 'rejected'].includes(String(project.next_milestone.status || '')) ? (
              <Link
                href={`/contractor/milestones/submit/${project.next_milestone.id}`}
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-primary/40 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
              >
                Submit Proof
              </Link>
            ) : (
              <Link
                href="/contractor/projects/invitations"
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-border/70 px-4 py-2 text-sm font-medium text-muted transition-colors hover:text-text"
              >
                Manage Invitation
              </Link>
            )}
          </div>
        </section>
      ) : null}

      <section className="rounded-2xl border border-border/70 bg-card p-5">
        <h2 className="font-syne text-xl font-bold text-text">Milestones</h2>

        {project.milestones.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No milestones have been configured for this project yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {project.milestones.map((milestone, index) => (
              <article key={milestone.id} className="overflow-hidden rounded-xl border border-border/70 bg-bg/60 p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-text break-words [overflow-wrap:anywhere]">
                      {index + 1}. {milestone.title}
                    </p>
                    {milestone.description ? (
                      <p className="mt-1 text-xs text-muted break-words [overflow-wrap:anywhere]">{milestone.description}</p>
                    ) : null}
                    <p className="mt-2 text-xs text-muted">
                      Deadline: {formatDate(milestone.deadline)}
                      {milestone.paid_at ? ` · Paid: ${formatDate(milestone.paid_at)}` : ''}
                      {milestone.submitted_at ? ` · Submitted: ${formatDate(milestone.submitted_at)}` : ''}
                    </p>
                  </div>

                  <div className="text-left md:shrink-0 md:text-right">
                    <p className="text-sm font-semibold text-text">{formatINR(milestone.amount)}</p>
                    <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${milestoneStatusStyles[milestone.status] || 'border-border/70 text-muted bg-bg'}`}>
                      {String(milestone.status || '').replaceAll('_', ' ')}
                    </span>
                  </div>
                </div>

                {milestone.status === 'rejected' && milestone.rejection_reason ? (
                  <p className="mt-3 rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] px-3 py-2 text-xs text-[#EF4444] break-words [overflow-wrap:anywhere]">
                    Rejection reason: {milestone.rejection_reason}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
