'use client'

import { abbreviateAmount } from '@/lib/format'
import { useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { FolderKanban, Hourglass, IndianRupee, Lock, TriangleAlert } from 'lucide-react'
import { gsap } from '@/lib/gsap'
import { useBuilderSummary } from '@/hooks/useBuilderSummary'
import { useActionItems } from '@/hooks/useActionItems'
import { useRecentProjects } from '@/hooks/useRecentProjects'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const statusStyles: Record<string, string> = {
  open: 'text-muted bg-surface border border-border/70',
  funded: 'text-[#3FB950] bg-[rgba(63,185,80,0.12)] border border-[rgba(63,185,80,0.35)]',
  in_progress: 'text-[#9BA3AF] bg-surface border border-border/70',
  completed: 'text-[#22C55E] bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)]',
  disputed: 'text-[#EF4444] bg-[rgba(239,68,68,0.12)] border border-[rgba(239,68,68,0.3)]',
}

const resolveBuilderActionUrl = (item: { type: string; action_url?: string | null }) => {
  const raw = String(item.action_url || '').trim()
  if (raw && raw !== '/builder' && raw !== '#') return raw

  switch (item.type) {
    case 'milestone_review':
      return '/builder/projects'
    case 'dispute':
      return '/builder/disputes'
    case 'fund_escrow':
      return '/builder/payments'
    case 'new_bids':
    case 'bid_expiring':
      return '/builder/projects'
    default:
      return '/builder/projects'
  }
}

export default function BuilderOverview() {
  const { user } = useUser()
  const { data: summary, loading: loadingSummary, error: errorSummary, retry: retrySummary } = useBuilderSummary()
  const { data: actionItems, loading: loadingActions, error: errorActions, retry: retryActions } = useActionItems()
  const { projects, deadlines, loading: loadingProjects, error: errorProjects, retry: retryProjects } = useRecentProjects()

  const loading = loadingSummary || loadingActions || loadingProjects
  const error = errorSummary || errorActions || errorProjects

  const greeting = useMemo(() => {
    const hour = new Date().getHours()
    if (hour <= 11) return 'Good morning'
    if (hour <= 16) return 'Good afternoon'
    return 'Good evening'
  }, [])

  // hardcoded as requested for this milestone (buttons hidden)
  const pendingMilestoneQuickCount = 0
  const openDisputeQuickCount = 0
  const fundEscrowQuickCount = 0

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.stat-card', {
        y: 30,
        opacity: 0,
        duration: 0.5,
        stagger: 0.1,
        ease: 'back.out(1.4)',
        delay: 0.1,
      })

      gsap.from('.action-panel', {
        x: -20,
        opacity: 0,
        duration: 0.4,
        delay: 0.4,
      })

      gsap.from('.project-row', {
        x: -15,
        opacity: 0,
        duration: 0.35,
        stagger: 0.06,
        delay: 0.5,
      })
    })

    return () => ctx.revert()
  }, [projects, actionItems, loading])

  if (error) {
    return (
      <div className="page-content">
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-sm text-[#EF4444] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            onClick={() => {
              retrySummary()
              retryActions()
              retryProjects()
            }}
            className="rounded-md border border-[rgba(239,68,68,0.4)] px-3 py-1.5 text-xs font-semibold hover:bg-[rgba(239,68,68,0.12)]"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="page-content space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-syne text-3xl font-bold text-text">
            {greeting}, {user?.firstName || 'Builder'}! 
          </h2>
          <p className="mt-1 text-sm text-muted">Here&apos;s what needs your attention today.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {pendingMilestoneQuickCount > 0 ? (
            <Link href="/builder/projects" className="btn-primary rounded-xl px-3 py-2 text-sm">
              Review {pendingMilestoneQuickCount} Pending Milestones
            </Link>
          ) : null}
          {openDisputeQuickCount > 0 ? (
            <Link href="/builder/disputes" className="rounded-lg border border-[rgba(239,68,68,0.45)] px-3 py-2 text-sm font-semibold text-[#EF4444]">
              {openDisputeQuickCount} Open Disputes
            </Link>
          ) : null}
          {fundEscrowQuickCount > 0 ? (
            <Link href="/builder/payments" className="rounded-lg border border-[rgba(245,166,35,0.45)] px-3 py-2 text-sm font-semibold text-[#F5A623]">
              Fund Escrow for {fundEscrowQuickCount} Projects
            </Link>
          ) : null}
        </div>
      </section>

      <section className="py-2">
        <p className="text-sm text-muted">Welcome back</p>
        <h3 className="mt-1 max-w-xl text-2xl font-semibold text-text">Your workspace, streamlined for speed and clarity.</h3>
        <p className="mt-2 max-w-xl text-sm text-muted">Track projects, milestones, escrow, and action items from one place.</p>
      </section>

      <section className="rounded-2xl border border-border/70 bg-surface p-4 md:p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border/70 bg-card p-4 md:p-5">
                <div className="h-3 w-24 animate-pulse rounded bg-border" />
                <div className="mt-4 h-9 w-20 animate-pulse rounded bg-border" />
                <div className="mt-4 h-3 w-36 animate-pulse rounded bg-border" />
              </div>
            ))
          : (
            <>
              <div className="stat-card rounded-xl border border-border/70 bg-card p-4 md:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Total Projects</p>
                  <FolderKanban className="h-4 w-4 text-muted/80" />
                </div>
                <p className="mt-3 font-syne text-4xl font-bold text-text">{summary?.total_projects || 0}</p>
                <div className="mt-3 text-xs">
                  <span className="text-[#22C55E]">{summary?.active_count || 0} active</span>
                  <span className="mx-2 text-muted/60">|</span>
                  <span className="text-muted">+ {summary?.this_month_projects || 0} this month</span>
                </div>
              </div>

              <div className="stat-card rounded-xl border border-border/70 bg-card p-4 md:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Active Escrow</p>
                  <Lock className="h-4 w-4 text-muted/80" />
                </div>
                <p className="mt-3 font-syne text-4xl font-bold text-text">{formatINR(summary?.active_escrow || 0)}</p>
                <div className="mt-3 text-xs text-muted">
                  across {summary?.projects_with_escrow || 0} projects
                  <span className="mx-2 text-muted/60">|</span>
                  <span className="text-muted">₹0 pending release</span>
                </div>
              </div>

              <div className="stat-card rounded-xl border border-border/70 bg-card p-4 md:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Pending Review</p>
                  <Hourglass className="h-4 w-4 text-muted/80" />
                </div>
                <p className="mt-3 font-syne text-4xl font-bold text-text">{summary?.pending_milestones || 0}</p>
                <div className="mt-3 flex items-center gap-2 text-xs text-muted">
                  <span>milestones awaiting review</span>
                  {(summary?.pending_milestones || 0) > 0 ? (
                    <span className="rounded-full border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.14)] px-2 py-0.5 text-[10px] font-semibold text-[#EF4444]">
                      Needs attention
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="stat-card rounded-xl border border-border/70 bg-card p-4 md:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Total Released</p>
                  <IndianRupee className="h-4 w-4 text-muted/80" />
                </div>
                <p className="mt-3 font-syne text-4xl font-bold text-text">{formatINR(summary?.total_released || 0)}</p>
                <div className="mt-3 text-xs">
                  <span className="text-muted">paid to contractors</span>
                  <span className="mx-2 text-muted/60">|</span>
                  <span className="text-[#22C55E]">+{formatINR(summary?.this_month_released || 0)} this month</span>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {actionItems.length > 0 ? (
        <section className="action-panel rounded-2xl border border-border/70 bg-surface px-4 py-5 md:px-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-text">
            <TriangleAlert className="h-4 w-4" /> ACTION REQUIRED
          </div>
          <div className="divide-y divide-border/80">
            {actionItems.map((item, index) => (
              <div key={`${item.type}-${index}`} className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
                <p className="text-sm text-text">{item.icon ? `${item.icon} ` : ''}{item.message}</p>
                <Link
                  href={resolveBuilderActionUrl(item)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                    item.type === 'dispute'
                      ? 'border-[rgba(239,68,68,0.45)] text-[#EF4444]'
                      : item.type === 'bid_expiring'
                        ? 'border-[rgba(245,158,11,0.45)] text-amber-300'
                        : item.type === 'new_bids'
                          ? 'border-primary/45 text-primary'
                      : item.type === 'fund_escrow'
                        ? 'border-[rgba(249,115,22,0.45)] text-[#F97316]'
                        : 'border-border text-muted'
                  }`}
                >
                  Action →
                </Link>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-2xl border border-border/70 bg-surface p-4 md:p-5">
        <div className="flex items-center justify-between pb-3 border-b border-border/70">
          <h3 className="text-xl font-semibold text-text">Recent Projects</h3>
          <Link href="/builder/projects" className="text-sm font-semibold text-muted">View All →</Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-12 animate-pulse rounded bg-border" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="text-4xl text-[#555555]"></div>
            <p className="mt-3 font-syne text-lg text-text">No projects yet</p>
            <p className="mt-1 text-sm text-muted">Post your first project to get started.</p>
            <Link href="/builder/projects/new" className="btn-primary mt-4 px-4 py-2 text-sm">+ Post New Project</Link>
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="text-[11px] uppercase tracking-[0.12em] text-muted border-b border-border/70">
                  <th className="px-5 py-4">Project Name</th>
                  <th className="px-5 py-4">Contractor</th>
                  <th className="px-5 py-4">Milestones</th>
                  <th className="px-5 py-4">Escrow Locked</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => {
                  const progress = project.total_milestones > 0 ? Math.round((project.completed_milestones / project.total_milestones) * 100) : 0

                  return (
                    <tr key={project.id} className="project-row border-b border-border/70 transition-colors hover:bg-card">
                      <td className="px-5 py-4 text-sm text-text">{project.title}</td>
                      <td className="px-5 py-4 text-sm text-muted">{project.contractor_name || 'Not assigned'}</td>
                      <td className="px-5 py-4 text-sm text-text">
                        <div>{project.completed_milestones}/{project.total_milestones}</div>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-border">
                          <div className="h-full rounded-full bg-[#30363D]" style={{ width: `${progress}%` }} />
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-text">{formatINR(project.escrow_amount || 0)}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[project.status] || 'text-[#888888] border border-[#2A2A2A]'}`}>
                          {project.status.replaceAll('_', ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <Link href={`/builder/projects/${project.id}`} className="rounded-md border border-[#84CC16]/40 px-2.5 py-1.5 text-xs font-semibold text-[#84CC16]">
                          Manage →
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border/70 bg-surface p-4 md:p-5">
        <h3 className="text-lg font-semibold text-text">Upcoming Milestone Deadlines</h3>

        {deadlines.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted"> No upcoming deadlines</p>
        ) : (
          <div className="mt-3 space-y-2">
            {deadlines.slice(0, 5).map((deadline) => {
              const isDone = deadline.completed
              const isOverdue = deadline.days_remaining < 0
              const isCritical = deadline.days_remaining <= 3
              const isWarning = deadline.days_remaining <= 7

              let dotClass = 'bg-[#888888]'
              let statusText = `${deadline.days_remaining} days`
              let statusClass = 'text-[#888888]'

              if (isDone) {
                dotClass = 'bg-[#22C55E]'
                statusText = 'DONE'
                statusClass = 'text-[#22C55E]'
              } else if (isOverdue) {
                dotClass = 'bg-[#EF4444]'
                statusText = 'OVERDUE'
                statusClass = 'text-[#EF4444]'
              } else if (isCritical) {
                dotClass = 'bg-[#EF4444]'
                statusClass = 'text-[#EF4444]'
              } else if (isWarning) {
                dotClass = 'bg-[#F97316]'
                statusClass = 'text-[#F97316]'
              }

              return (
                <div key={deadline.id} className="flex items-center justify-between gap-3 border-b border-border/70 px-2 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`h-2 w-2 flex-shrink-0 rounded-full ${dotClass}`} />
                    <p className="truncate text-sm text-text">
                      {deadline.title} — <span className="text-muted">{deadline.project_name}</span>
                    </p>
                  </div>
                  <p className={`text-xs font-semibold ${statusClass}`}>{statusText}</p>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
