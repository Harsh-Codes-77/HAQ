'use client'

import { abbreviateAmount } from '@/lib/format'
import { useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { Briefcase, IndianRupee, Clock, CheckCircle, TriangleAlert, ArrowRight, ChevronRight } from 'lucide-react'
import { gsap } from '@/lib/gsap'
import { useContractorSummary } from '@/hooks/useContractorSummary'
import { useContractorActionItems } from '@/hooks/useContractorActionItems'
import { useContractorProjects } from '@/hooks/useContractorProjects'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const statusStyles: Record<string, string> = {
  open: 'text-muted bg-surface border border-border/70',
  funded: 'text-[#3FB950] bg-[rgba(63,185,80,0.12)] border border-[rgba(63,185,80,0.35)]',
  in_progress: 'text-[#F5A623] bg-[rgba(245,166,35,0.12)] border border-[rgba(245,166,35,0.35)]',
  completed: 'text-[#22C55E] bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)]',
  disputed: 'text-[#EF4444] bg-[rgba(239,68,68,0.12)] border border-[rgba(239,68,68,0.3)]',
}

const resolveContractorActionUrl = (item: { type: string; action_url?: string | null }) => {
  const raw = String(item.action_url || '').trim()
  if (raw && raw !== '/contractor' && raw !== '#') {
    return raw === '/contractor/projects' ? '/contractor/active-projects' : raw
  }

  switch (item.type) {
    case 'resubmit_milestone':
    case 'submit_milestone':
    case 'dispute':
      return '/contractor/milestones'
    case 'invitation':
      return '/contractor/projects/invitations'
    case 'profile':
      return '/contractor/profile'
    default:
      return '/contractor/active-projects'
  }
}

export default function ContractorOverview() {
  const { user } = useUser()
  const { data: summary, loading: loadingSummary } = useContractorSummary()
  const { items: actionItems, loading: loadingActions } = useContractorActionItems()
  const { projects, loading: loadingProjects, error: errorProjects } = useContractorProjects()

  const loading = loadingSummary || loadingActions || loadingProjects

  const greeting = useMemo(() => {
    const hour = new Date().getHours()
    if (hour <= 11) return 'Good morning'
    if (hour <= 16) return 'Good afternoon'
    return 'Good evening'
  }, [])

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.stat-card', { y: 30, opacity: 0, duration: 0.5, stagger: 0.1, ease: 'back.out(1.4)', delay: 0.1 })
      gsap.from('.action-panel', { x: -20, opacity: 0, duration: 0.4, delay: 0.4 })
      gsap.from('.project-row', { x: -15, opacity: 0, duration: 0.35, stagger: 0.06, delay: 0.5 })
    })
    return () => ctx.revert()
  }, [projects, actionItems, loading])

  return (
    <div className="page-content space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-syne text-3xl font-bold text-text">
            {greeting}, {user?.firstName || 'Contractor'}! 
          </h2>
          <p className="mt-1 text-sm text-muted">Here&apos;s your work summary for today.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/contractor/browse" className="btn-primary rounded-xl px-4 py-2 text-sm">
             Browse Projects
          </Link>
          <Link href="/contractor/milestones" className="rounded-xl border border-border/70 px-4 py-2 text-sm font-medium text-muted hover:text-text hover:border-border/80 transition-colors">
            Submit Milestones
          </Link>
        </div>
      </section>

      {/* Profile completion banner */}
      {!loadingSummary && summary && (summary.profile_completion || 0) < 70 && (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-amber-400 text-lg"></span>
            <div>
              <p className="text-sm font-semibold text-amber-300">Profile {summary.profile_completion || 0}% complete</p>
              <p className="text-xs text-muted">Complete your profile to get more visibility from builders</p>
            </div>
          </div>
          <Link href="/contractor/profile" className="text-xs font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1">
            Complete <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
      )}

      {/* Stats */}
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
                    <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Active Projects</p>
                    <Briefcase className="h-4 w-4 text-muted/80" />
                  </div>
                  <p className="mt-3 font-syne text-4xl font-bold text-text">{summary?.active_projects || 0}</p>
                  <p className="mt-3 text-xs text-muted">currently in progress</p>
                </div>

                <div className="stat-card rounded-xl border border-border/70 bg-card p-4 md:p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Total Earned</p>
                    <IndianRupee className="h-4 w-4 text-muted/80" />
                  </div>
                  <p className="mt-3 font-syne text-4xl font-bold text-text">{formatINR(summary?.total_earned || 0)}</p>
                  <div className="mt-3 text-xs">
                    <span className="text-[#22C55E]">+{formatINR(summary?.this_month_earned || 0)} this month</span>
                  </div>
                </div>

                <div className="stat-card rounded-xl border border-border/70 bg-card p-4 md:p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Pending Approval</p>
                    <Clock className="h-4 w-4 text-muted/80" />
                  </div>
                  <p className="mt-3 font-syne text-4xl font-bold text-text">{summary?.pending_approval || 0}</p>
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted">
                    <span>milestones awaiting review</span>
                    {(summary?.pending_approval || 0) > 0 && (
                      <span className="rounded-full border border-[rgba(245,166,35,0.35)] bg-[rgba(245,166,35,0.14)] px-2 py-0.5 text-[10px] font-semibold text-[#F5A623]">
                        Pending
                      </span>
                    )}
                  </div>
                </div>

                <div className="stat-card rounded-xl border border-border/70 bg-card p-4 md:p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Profile Score</p>
                    <CheckCircle className="h-4 w-4 text-muted/80" />
                  </div>
                  <p className="mt-3 font-syne text-4xl font-bold text-text">{summary?.profile_completion || 0}%</p>
                  <div className="mt-3">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${summary?.profile_completion || 0}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted">profile complete</p>
                  </div>
                </div>
              </>
            )}
        </div>
      </section>

      {/* Action Items */}
      {actionItems.filter(i => i.priority === 'high').length > 0 && (
        <section className="action-panel rounded-2xl border border-border/70 bg-surface px-4 py-5 md:px-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-text">
            <TriangleAlert className="h-4 w-4" /> ACTION REQUIRED
          </div>
          <div className="divide-y divide-border/80">
            {actionItems.filter(i => i.priority === 'high').map((item, index) => (
              <div key={`${item.type}-${index}`} className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
                <p className="text-sm text-text">{item.message}</p>
                <Link
                  href={resolveContractorActionUrl(item)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1 ${
                    item.type === 'resubmit_milestone'
                      ? 'border-[rgba(239,68,68,0.45)] text-[#EF4444]'
                      : 'border-[rgba(63,185,80,0.45)] text-[#3FB950]'
                  }`}
                >
                  Action <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Active Projects */}
      <section className="rounded-2xl border border-border/70 bg-surface p-4 md:p-5">
        <div className="flex items-center justify-between pb-3 border-b border-border/70">
          <h3 className="text-xl font-semibold text-text">Active Projects</h3>
          <Link href="/contractor/active-projects" className="text-sm font-semibold text-muted">View All →</Link>
        </div>

        {loadingProjects ? (
          <div className="space-y-3 mt-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-12 animate-pulse rounded bg-border" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="text-4xl text-[#555555]"></div>
            <p className="mt-3 font-syne text-lg text-text">No active projects</p>
            <p className="mt-1 text-sm text-muted">Browse available projects and apply to get started.</p>
            <Link href="/contractor/browse" className="btn-primary mt-4 px-4 py-2 text-sm"> Browse Projects</Link>
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full min-w-[700px] text-left">
              <thead>
                <tr className="text-[11px] uppercase tracking-[0.12em] text-muted border-b border-border/70">
                  <th className="px-4 py-4">Project</th>
                  <th className="px-4 py-4">Builder</th>
                  <th className="px-4 py-4">Progress</th>
                  <th className="px-4 py-4">Earnings</th>
                  <th className="px-4 py-4">Status</th>
                  <th className="px-4 py-4">Next Milestone</th>
                </tr>
              </thead>
              <tbody>
                {projects.slice(0, 5).map((project) => {
                  const progress = project.total_milestones > 0
                    ? Math.round((project.completed_milestones / project.total_milestones) * 100) : 0

                  return (
                    <tr key={project.id} className="project-row border-b border-border/70 transition-colors hover:bg-card">
                      <td className="px-4 py-4 text-sm text-text font-medium">{project.title}</td>
                      <td className="px-4 py-4 text-sm text-muted">{project.builder_name}</td>
                      <td className="px-4 py-4 text-sm text-text">
                        <div>{project.completed_milestones}/{project.total_milestones}</div>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-border">
                          <div className="h-full rounded-full bg-primary/70" style={{ width: `${progress}%` }} />
                        </div>
                      </td>
                      <td className="px-4 py-4 text-sm">
                        <span className="text-[#22C55E]">{formatINR(project.paid_value)}</span>
                        <span className="text-muted"> / {formatINR(project.my_total)}</span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[project.status] || 'text-muted border border-border/70'}`}>
                          {project.status.replaceAll('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        {project.next_milestone ? (
                          <Link href={`/contractor/milestones/submit/${project.next_milestone.id}`} className="rounded-md border border-primary/40 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors">
                            Submit →
                          </Link>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
