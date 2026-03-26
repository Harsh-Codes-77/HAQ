'use client'

import { useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { AlertCircle, FolderKanban, Hourglass, IndianRupee, Lock, TriangleAlert } from 'lucide-react'
import { gsap } from '@/lib/gsap'
import { useBuilderSummary } from '@/hooks/useBuilderSummary'
import { useActionItems } from '@/hooks/useActionItems'
import { useRecentProjects } from '@/hooks/useRecentProjects'

const formatINR = (value: number) => `₹${(value || 0).toLocaleString('en-IN')}`

const statusStyles: Record<string, string> = {
  open: 'text-[#3B82F6] bg-[rgba(59,130,246,0.12)] border border-[rgba(59,130,246,0.3)]',
  funded: 'text-[#F5A623] bg-[rgba(245,166,35,0.12)] border border-[rgba(245,166,35,0.3)]',
  in_progress: 'text-[#8B5CF6] bg-[rgba(139,92,246,0.12)] border border-[rgba(139,92,246,0.3)]',
  completed: 'text-[#22C55E] bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)]',
  disputed: 'text-[#EF4444] bg-[rgba(239,68,68,0.12)] border border-[rgba(239,68,68,0.3)]',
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
          <h2 className="font-syne text-3xl font-bold text-[#F0F0F0]">
            {greeting}, {user?.firstName || 'Builder'}! 👋
          </h2>
          <p className="mt-1 text-sm text-[#888888]">Here&apos;s what needs your attention today.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {pendingMilestoneQuickCount > 0 ? (
            <Link href="/builder" className="rounded-lg bg-[#F5A623] px-3 py-2 text-sm font-semibold text-black">
              Review {pendingMilestoneQuickCount} Pending Milestones
            </Link>
          ) : null}
          {openDisputeQuickCount > 0 ? (
            <Link href="/builder" className="rounded-lg border border-[rgba(239,68,68,0.45)] px-3 py-2 text-sm font-semibold text-[#EF4444]">
              {openDisputeQuickCount} Open Disputes
            </Link>
          ) : null}
          {fundEscrowQuickCount > 0 ? (
            <Link href="/builder" className="rounded-lg border border-[rgba(245,166,35,0.45)] px-3 py-2 text-sm font-semibold text-[#F5A623]">
              Fund Escrow for {fundEscrowQuickCount} Projects
            </Link>
          ) : null}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-6">
                <div className="h-3 w-24 animate-pulse rounded bg-[#2A2A2A]" />
                <div className="mt-4 h-9 w-20 animate-pulse rounded bg-[#2A2A2A]" />
                <div className="mt-4 h-3 w-36 animate-pulse rounded bg-[#2A2A2A]" />
              </div>
            ))
          : (
            <>
              <div className="stat-card rounded-xl border border-[#2A2A2A] border-l-[3px] border-l-[#F5A623] bg-[#1A1A1A] p-6 transition-colors hover:border-[rgba(245,166,35,0.4)]">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#888888]">Total Projects</p>
                  <FolderKanban className="h-4 w-4 text-[#F5A623]" />
                </div>
                <p className="mt-3 font-syne text-4xl font-bold text-[#F0F0F0]">{summary?.total_projects || 0}</p>
                <div className="mt-3 text-xs">
                  <span className="text-[#22C55E]">{summary?.active_count || 0} active</span>
                  <span className="mx-2 text-[#555555]">|</span>
                  <span className="text-[#888888]">+ {summary?.this_month_projects || 0} this month</span>
                </div>
              </div>

              <div className="stat-card rounded-xl border border-[#2A2A2A] border-l-[3px] border-l-[#F5A623] bg-[#1A1A1A] p-6 transition-colors hover:border-[rgba(245,166,35,0.4)]">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#888888]">Active Escrow</p>
                  <Lock className="h-4 w-4 text-[#F5A623]" />
                </div>
                <p className="mt-3 font-syne text-4xl font-bold text-[#F0F0F0]">{formatINR(summary?.active_escrow || 0)}</p>
                <div className="mt-3 text-xs text-[#888888]">
                  across {summary?.projects_with_escrow || 0} projects
                  <span className="mx-2 text-[#555555]">|</span>
                  <span className="text-[#F5A623]">₹0 pending release</span>
                </div>
              </div>

              <div className={`stat-card rounded-xl border border-[#2A2A2A] border-l-[3px] bg-[#1A1A1A] p-6 transition-colors hover:border-[rgba(245,166,35,0.4)] ${
                (summary?.pending_milestones || 0) > 0 ? 'border-l-[#EF4444]' : 'border-l-[#F5A623]'
              }`}>
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#888888]">Pending Review</p>
                  <Hourglass className="h-4 w-4 text-[#F5A623]" />
                </div>
                <p className="mt-3 font-syne text-4xl font-bold text-[#F0F0F0]">{summary?.pending_milestones || 0}</p>
                <div className="mt-3 flex items-center gap-2 text-xs text-[#888888]">
                  <span>milestones awaiting review</span>
                  {(summary?.pending_milestones || 0) > 0 ? (
                    <span className="rounded-full border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.14)] px-2 py-0.5 text-[10px] font-semibold text-[#EF4444]">
                      Needs attention
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="stat-card rounded-xl border border-[#2A2A2A] border-l-[3px] border-l-[#22C55E] bg-[#1A1A1A] p-6 transition-colors hover:border-[rgba(245,166,35,0.4)]">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#888888]">Total Released</p>
                  <IndianRupee className="h-4 w-4 text-[#22C55E]" />
                </div>
                <p className="mt-3 font-syne text-4xl font-bold text-[#F0F0F0]">{formatINR(summary?.total_released || 0)}</p>
                <div className="mt-3 text-xs">
                  <span className="text-[#888888]">paid to contractors</span>
                  <span className="mx-2 text-[#555555]">|</span>
                  <span className="text-[#22C55E]">+{formatINR(summary?.this_month_released || 0)} this month</span>
                </div>
              </div>
            </>
          )}
      </section>

      {actionItems.length > 0 ? (
        <section className="action-panel rounded-xl border border-[rgba(245,166,35,0.4)] bg-[rgba(245,166,35,0.05)] p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#F5A623]">
            <TriangleAlert className="h-4 w-4" /> ACTION REQUIRED
          </div>
          <div className="divide-y divide-[#2A2A2A]">
            {actionItems.map((item, index) => (
              <div key={`${item.type}-${index}`} className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
                <p className="text-sm text-[#F0F0F0]">{item.message}</p>
                <Link
                  href={item.action_url}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                    item.type === 'dispute'
                      ? 'border-[rgba(239,68,68,0.45)] text-[#EF4444]'
                      : item.type === 'fund_escrow'
                        ? 'border-[rgba(249,115,22,0.45)] text-[#F97316]'
                        : 'border-[rgba(245,166,35,0.45)] text-[#F5A623]'
                  }`}
                >
                  Action →
                </Link>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A]">
        <div className="flex items-center justify-between border-b border-[#2A2A2A] px-5 py-4">
          <h3 className="font-syne text-xl font-semibold text-[#F0F0F0]">Recent Projects</h3>
          <Link href="/builder" className="text-sm font-semibold text-[#F5A623]">View All →</Link>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-12 animate-pulse rounded bg-[#2A2A2A]" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
            <div className="text-4xl text-[#555555]">🏗️</div>
            <p className="mt-3 font-syne text-lg text-[#F0F0F0]">No projects yet</p>
            <p className="mt-1 text-sm text-[#888888]">Post your first project to get started.</p>
            <Link href="/builder/projects/new" className="mt-4 rounded-lg bg-[#F5A623] px-4 py-2 text-sm font-semibold text-black">+ Post New Project</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="bg-[#111111] text-[11px] uppercase tracking-[0.12em] text-[#888888]">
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
                    <tr key={project.id} className="project-row border-t border-[#2A2A2A] bg-[#1A1A1A] transition-colors hover:bg-[#212121]">
                      <td className="px-5 py-4 text-sm text-[#F0F0F0]">{project.title}</td>
                      <td className="px-5 py-4 text-sm text-[#888888]">{project.contractor_name || 'Not assigned'}</td>
                      <td className="px-5 py-4 text-sm text-[#F0F0F0]">
                        <div>{project.completed_milestones}/{project.total_milestones}</div>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-[#2A2A2A]">
                          <div className="h-full rounded-full bg-[#F5A623]" style={{ width: `${progress}%` }} />
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-[#F0F0F0]">{formatINR(project.escrow_amount || 0)}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[project.status] || 'text-[#888888] border border-[#2A2A2A]'}`}>
                          {project.status.replaceAll('_', ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <Link href="/builder" className="rounded-md border border-[rgba(245,166,35,0.45)] px-2.5 py-1.5 text-xs font-semibold text-[#F5A623]">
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

      <section className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-5">
        <h3 className="font-syne text-lg font-semibold text-[#F0F0F0]">Upcoming Milestone Deadlines</h3>

        {deadlines.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#888888]">🎉 No upcoming deadlines</p>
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
                <div key={deadline.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#2A2A2A] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`h-2 w-2 flex-shrink-0 rounded-full ${dotClass}`} />
                    <p className="truncate text-sm text-[#F0F0F0]">
                      {deadline.title} — <span className="text-[#888888]">{deadline.project_name}</span>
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
