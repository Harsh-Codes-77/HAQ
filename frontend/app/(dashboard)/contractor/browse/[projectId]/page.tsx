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
import BidSubmissionForm, { type BidMilestone } from '@/components/bidding/BidSubmissionForm'
import MyCurrentBidCard from '@/components/bidding/MyCurrentBidCard'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const getDurationDays = (start?: string, end?: string) => {
  if (!start || !end) return 0
  const startDate = new Date(start)
  const endDate = new Date(end)
  if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime())) return 0

  const diff = endDate.getTime() - startDate.getTime()
  return Math.max(1, Math.round(diff / (1000 * 60 * 60 * 24)))
}

const maskBuilderName = (name: string) => {
  const trimmed = String(name || '').trim()
  if (!trimmed) return 'Builder'
  if (trimmed.length <= 2) return `${trimmed[0] || 'B'}***`
  return `${trimmed[0]}${trimmed[1]}***`
}

export default function ProjectBidPage() {
  const { user } = useUser()
  const { projectId } = useParams() as { projectId: string }

  const [project, setProject] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const loadProject = useCallback(async () => {
    if (!user?.id || !projectId) return

    setLoading(true)
    setFetchError(null)

    try {
      const response = await api.get(`/projects/public/${projectId}`, {
        headers: authHeaders(user.id),
      })
      setProject(response.data)
    } catch (err: any) {
      setFetchError(err?.response?.data?.error || 'Project not found')
      setProject(null)
    } finally {
      setLoading(false)
    }
  }, [projectId, user?.id])

  useEffect(() => {
    void loadProject()
  }, [loadProject, refreshTick])

  useEffect(() => {
    if (!project?.bid_deadline) return

    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 60 * 1000)

    return () => {
      window.clearInterval(id)
    }
  }, [project?.bid_deadline])

  const milestones: BidMilestone[] = useMemo(() => {
    if (!Array.isArray(project?.milestones)) return []
    return [...project.milestones]
      .sort((a: any, b: any) => Number(a.sequence_order || 0) - Number(b.sequence_order || 0))
      .map((item: any) => ({
        id: String(item.id),
        title: String(item.title || 'Milestone'),
        amount: Number(item.amount || 0),
        deadline: item.deadline ? String(item.deadline) : undefined,
      }))
  }, [project?.milestones])

  const projectDuration = useMemo(() => {
    const fromDates = getDurationDays(project?.start_date, project?.end_date)
    if (fromDates > 0) return fromDates
    if (milestones.length > 0) return Math.max(14, milestones.length * 12)
    return 60
  }, [milestones.length, project?.end_date, project?.start_date])

  const hasBid = Boolean(project?.has_bid && project?.my_bid?.id)
  const contractorProfileCompletion = Number(project?.contractor_profile_completion || 0)
  const deadlineTs = project?.bid_deadline ? new Date(project.bid_deadline).getTime() : Number.NaN
  const biddingClosed = Boolean(project?.bidding_closed_at) || (Number.isFinite(deadlineTs) ? nowMs >= deadlineTs : false)

  const biddingCountdown = useMemo(() => {
    if (!project?.bid_deadline) {
      return {
        label: '📅 Open bidding',
        subLabel: 'No bid deadline has been set for this project.',
        tone: 'border-border/70 bg-bg text-muted',
      }
    }

    const deadline = new Date(project.bid_deadline)
    const deadlineMs = deadline.getTime()
    if (!Number.isFinite(deadlineMs) || deadlineMs <= nowMs) {
      return {
        label: '⏰ Bidding closed',
        subLabel: `Closed on ${new Date(project.bid_deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
        tone: 'border-border/80 bg-bg text-muted',
      }
    }

    const diffMs = deadlineMs - nowMs
    const totalHours = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60)))
    const days = Math.floor(totalHours / 24)
    const hours = totalHours % 24

    return {
      label: `⏱ Bidding closes in ${days} days ${hours} hours`,
      subLabel: `Deadline: ${deadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
      tone: totalHours <= 24
        ? 'border-[rgba(239,68,68,0.45)] bg-[rgba(239,68,68,0.08)] text-[#EF4444]'
        : 'border-primary/30 bg-primary/5 text-primary',
    }
  }, [nowMs, project?.bid_deadline])

  if (loading) {
    return (
      <div className="page-content flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (fetchError || !project) {
    return (
      <div className="page-content">
        <div className="flex items-center gap-3 rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-sm text-[#EF4444]">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {fetchError || 'Project not found'}
        </div>
        <Link href="/contractor/browse" className="mt-4 inline-flex items-center gap-2 text-sm text-muted hover:text-text">
          <ArrowLeft className="h-4 w-4" /> Back to Browse
        </Link>
      </div>
    )
  }

  return (
    <div className="page-content space-y-6 pb-8">
      <Link href="/contractor/browse" className="inline-flex items-center gap-2 text-sm text-muted hover:text-text">
        <ArrowLeft className="h-4 w-4" /> Back to Browse
      </Link>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.9fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-border/70 bg-card p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="mb-1 text-xs text-muted capitalize">
                  <Building2 className="mr-1 inline h-3 w-3" />
                  {project.project_type?.replace('_', ' ')}
                </p>
                <h1 className="font-syne text-2xl font-bold text-text">{project.title}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{project.city}, {project.state}</span>
                  <span className="inline-flex items-center gap-1"><IndianRupee className="h-3 w-3" />{formatINR(Number(project.total_amount || 0))}</span>
                  {project.start_date && project.end_date ? (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {new Date(project.start_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} - {new Date(project.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" />{projectDuration} days</span>
                </div>
              </div>

              <div className="text-right">
                <p className="text-[10px] uppercase tracking-[0.14em] text-muted">Bid Activity</p>
                <p className="mt-1 text-lg font-bold text-primary">{Number(project.total_bids || 0)}</p>
                <p className="text-xs text-muted">Lowest: {project.lowest_bid ? formatINR(Number(project.lowest_bid)) : 'No bids yet'}</p>
              </div>
            </div>
            {project.description ? <p className="mt-4 text-sm leading-relaxed text-muted">{project.description}</p> : null}

            <div className={`mt-4 rounded-xl border p-3 ${biddingCountdown.tone}`}>
              <p className="text-sm font-semibold">{biddingCountdown.label}</p>
              <p className="mt-1 text-xs opacity-90">{biddingCountdown.subLabel}</p>
              {Number(project.minimum_bid_amount || 0) > 0 ? (
                <p className="mt-2 text-xs font-medium">Minimum bid: {formatINR(Number(project.minimum_bid_amount || 0))}</p>
              ) : null}
            </div>
          </section>

          {project.requirements ? (
            <section className="rounded-2xl border border-border/70 bg-card p-5">
              <h3 className="font-syne text-lg font-bold text-text">Requirements</h3>
              <div className="mt-3 space-y-2 text-sm text-muted">
                {project.requirements.gst_required ? <p>GST registration required</p> : null}
                {project.requirements.bocw_required ? <p>BOCW certificate required</p> : null}
                {project.requirements.insurance_required ? <p>Insurance required</p> : null}
                {(project.requirements.specializations || []).length > 0 ? (
                  <div>
                    <p className="mb-1 text-xs uppercase tracking-[0.14em] text-muted">Specializations</p>
                    <div className="flex flex-wrap gap-1.5">
                      {project.requirements.specializations.map((specialization: string) => (
                        <span key={specialization} className="rounded-lg border border-border/70 bg-bg px-2 py-1 text-xs text-text">
                          {specialization}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {milestones.length > 0 ? (
            <section className="rounded-2xl border border-border/70 bg-card p-5">
              <h3 className="font-syne text-lg font-bold text-text">Milestones</h3>
              <div className="mt-3 space-y-2">
                {milestones.map((milestone, index) => (
                  <div key={milestone.id} className="rounded-xl border border-border/70 bg-bg p-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-text">{index + 1}. {milestone.title}</p>
                      <p className="text-sm font-semibold text-primary">{formatINR(Number(milestone.amount || 0))}</p>
                    </div>
                    {milestone.deadline ? (
                      <p className="mt-1 text-xs text-muted">Deadline: {new Date(milestone.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="rounded-2xl border border-border/70 bg-card p-5">
            <h3 className="font-syne text-lg font-bold text-text">Builder Info</h3>
            <div className="mt-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-text">{maskBuilderName(String(project.builder_name || 'Builder'))}</p>
                <p className="text-xs text-muted">{project.builder_city || 'Location not shared'}</p>
              </div>
              <p className="text-xs text-muted">{project.builder_projects_posted || 0} projects posted</p>
            </div>
            {project.note_to_contractors ? (
              <p className="mt-3 rounded-lg border border-border/70 bg-bg p-3 text-xs italic text-muted">"{project.note_to_contractors}"</p>
            ) : null}
          </section>
        </div>

        <div className="space-y-4">
          {!hasBid && biddingClosed ? (
            <section className="rounded-2xl border border-border/70 bg-card p-5 text-center">
              <h3 className="font-syne text-xl font-bold text-text">Bidding Closed</h3>
              <p className="mt-2 text-sm text-muted">This project is no longer accepting new bids.</p>
              <div className="mt-4">
                <Link href="/contractor/browse" className="btn-primary rounded-xl px-4 py-2 text-sm">Browse More Projects</Link>
              </div>
            </section>
          ) : hasBid ? (
            <MyCurrentBidCard
              bid={{
                id: String(project.my_bid.id),
                bid_amount: Number(project.my_bid.bid_amount || 0),
                status: String(project.my_bid.status || 'active') as any,
                discount_percentage: project.my_bid.discount_percentage,
                proposed_duration_days: Number(project.my_bid.proposed_duration_days || projectDuration),
                created_at: String(project.my_bid.created_at || new Date().toISOString()),
                cover_message: project.my_bid.cover_message || '',
              }}
              projectBudget={Number(project.total_amount || 0)}
              totalBids={Number(project.total_bids || 0)}
              lowestBid={project.lowest_bid ? Number(project.lowest_bid) : null}
              onChangedAction={() => setRefreshTick((tick) => tick + 1)}
            />
          ) : (
            <section className="rounded-2xl border border-border/70 bg-card p-5">
              <BidSubmissionForm
                projectId={String(project.id)}
                projectTitle={String(project.title || 'Project')}
                projectBudget={Number(project.total_amount || 0)}
                projectDuration={projectDuration}
                projectMilestones={milestones}
                contractorProfileCompletion={contractorProfileCompletion}
                onSuccessAction={() => setRefreshTick((tick) => tick + 1)}
              />
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
