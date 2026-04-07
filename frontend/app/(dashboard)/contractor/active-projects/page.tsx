'use client'

import { abbreviateAmount } from '@/lib/format'
import { useState } from 'react'
import Link from 'next/link'
import { MapPin, IndianRupee, Calendar, ChevronRight, Building2 } from 'lucide-react'
import { useContractorProjects } from '@/hooks/useContractorProjects'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const statusStyles: Record<string, string> = {
  open: 'text-muted bg-surface border border-border/70',
  funded: 'text-[#3FB950] bg-[rgba(63,185,80,0.12)] border border-[rgba(63,185,80,0.35)]',
  in_progress: 'text-[#F5A623] bg-[rgba(245,166,35,0.12)] border border-[rgba(245,166,35,0.35)]',
  completed: 'text-[#22C55E] bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)]',
  disputed: 'text-[#EF4444] bg-[rgba(239,68,68,0.12)] border border-[rgba(239,68,68,0.3)]',
}

const FILTER_TABS = [
  { label: 'All', value: 'all' },
  { label: 'In Progress', value: 'in_progress' },
  { label: 'Funded', value: 'funded' },
  { label: 'Completed', value: 'completed' },
] as const

export default function ActiveProjectsPage() {
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const { projects, loading, error, retry } = useContractorProjects(filterStatus)

  if (error) {
    return (
      <div className="page-content">
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-sm text-[#EF4444] flex items-center justify-between">
          <span>{error}</span>
          <button onClick={retry} className="rounded-md border border-[rgba(239,68,68,0.4)] px-3 py-1.5 text-xs font-semibold hover:bg-[rgba(239,68,68,0.12)]">Retry</button>
        </div>
      </div>
    )
  }

  return (
    <div className="page-content space-y-6">
      {/* Filter Tabs */}
      <div className="border-b border-border/70">
        <div className="flex gap-0">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilterStatus(tab.value)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                filterStatus === tab.value ? 'text-text border-primary' : 'text-muted border-transparent hover:text-text/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
              <div className="h-5 w-48 animate-pulse rounded bg-border" />
              <div className="h-3 w-32 animate-pulse rounded bg-border" />
              <div className="grid grid-cols-3 gap-3">
                {[1, 2, 3].map((j) => <div key={j} className="h-12 animate-pulse rounded bg-border" />)}
              </div>
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-5xl mb-4"></div>
          <p className="font-syne text-lg font-semibold text-text">No projects found</p>
          <p className="mt-1 text-sm text-muted">
            {filterStatus !== 'all' ? 'Try a different filter' : 'Apply to projects to see them here'}
          </p>
          {filterStatus === 'all' && (
            <Link href="/contractor/browse" className="btn-primary mt-4 px-4 py-2 text-sm"> Browse Projects</Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((project) => {
            const progress = project.total_milestones > 0
              ? Math.round((project.completed_milestones / project.total_milestones) * 100) : 0
            const isOverdue = project.next_milestone?.days_remaining != null &&
              project.next_milestone.days_remaining < 0

            return (
              <div key={project.id} className="rounded-2xl border border-border/70 bg-card p-5 space-y-4 hover:border-border/80 transition-colors">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Building2 className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                      <p className="text-xs text-muted capitalize">{project.project_type.replace('_', ' ')}</p>
                    </div>
                    <h3 className="text-base font-semibold text-text line-clamp-2">{project.title}</h3>
                    <div className="flex items-center gap-1 mt-1">
                      <MapPin className="w-3 h-3 text-muted" />
                      <p className="text-xs text-muted">{project.city}</p>
                    </div>
                  </div>
                  <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[project.status] || 'text-muted border border-border/70'}`}>
                    {project.status.replaceAll('_', ' ')}
                  </span>
                </div>

                {/* Progress */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs text-muted">Progress • {project.completed_milestones}/{project.total_milestones} milestones</span>
                    <span className="text-xs font-semibold text-text">{progress}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-border overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${project.status === 'completed' ? 'bg-[#22C55E]' : 'bg-primary'}`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                {/* Earnings */}
                <div className="grid grid-cols-3 gap-3 border-y border-border/70 py-3">
                  <div>
                    <p className="text-[10px] text-muted uppercase tracking-wide">Contract</p>
                    <p className="text-sm font-semibold text-text mt-0.5">{formatINR(project.my_total)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted uppercase tracking-wide">Received</p>
                    <p className="text-sm font-semibold text-[#22C55E] mt-0.5">{formatINR(project.paid_value)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted uppercase tracking-wide">Pending</p>
                    <p className="text-sm font-semibold text-amber-400 mt-0.5">{formatINR(project.pending_value)}</p>
                  </div>
                </div>

                {/* Builder */}
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Builder: <span className="text-text">{project.builder_name}</span></span>
                </div>

                {/* Next milestone CTA */}
                {project.next_milestone && ['in_progress', 'funded'].includes(project.status) && (
                  <div className={`rounded-xl border px-3 py-2.5 flex items-center justify-between ${
                    isOverdue
                      ? 'border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.06)]'
                      : 'border-border bg-bg/50'
                  }`}>
                    <div>
                      <p className="text-xs text-muted mb-0.5">Next: {project.next_milestone.title}</p>
                      <div className="flex items-center gap-2">
                        <IndianRupee className="w-3 h-3 text-muted" />
                        <p className="text-xs font-semibold text-text">{formatINR(project.next_milestone.amount)}</p>
                        {project.next_milestone.deadline && (
                          <>
                            <Calendar className="w-3 h-3 text-muted ml-1" />
                            <p className={`text-xs font-semibold ${isOverdue ? 'text-[#EF4444]' : 'text-muted'}`}>
                              {isOverdue ? 'OVERDUE' : `${project.next_milestone.days_remaining}d left`}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                    {project.next_milestone.status === 'pending' && (
                      <Link
                        href={`/contractor/milestones/submit/${project.next_milestone.id}`}
                        className="flex items-center gap-1 rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                      >
                        Submit <ChevronRight className="w-3 h-3" />
                      </Link>
                    )}
                    {project.next_milestone.status === 'submitted' && (
                      <span className="text-xs font-semibold text-blue-400 border border-blue-400/30 rounded-lg px-3 py-1.5">
                        Under Review
                      </span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
