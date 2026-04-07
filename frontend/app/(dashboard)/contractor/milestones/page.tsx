'use client'

import { abbreviateAmount } from '@/lib/format'
import { useState } from 'react'
import Link from 'next/link'
import { CheckCircle, Clock, XCircle, AlertCircle, ChevronRight, Upload } from 'lucide-react'
import { useContractorMilestones } from '@/hooks/useContractorMilestones'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const TABS = [
  { label: 'Pending Submission', status: 'pending' },
  { label: 'Awaiting Approval', status: 'submitted' },
  { label: 'Approved & Paid', status: 'paid' },
  { label: 'Rejected', status: 'rejected' },
] as const

type TabStatus = typeof TABS[number]['status']

const statusConfig: Record<TabStatus, { color: string; bg: string; icon: any; label: string }> = {
  pending: { color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30', icon: AlertCircle, label: 'Pending' },
  submitted: { color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/30', icon: Clock, label: 'Awaiting Review' },
  paid: { color: 'text-[#22C55E]', bg: 'bg-[rgba(34,197,94,0.12)] border-[rgba(34,197,94,0.3)]', icon: CheckCircle, label: 'Paid' },
  rejected: { color: 'text-[#EF4444]', bg: 'bg-[rgba(239,68,68,0.08)] border-[rgba(239,68,68,0.3)]', icon: XCircle, label: 'Rejected' },
}

function MilestoneCard({ milestone, tabStatus }: { milestone: any; tabStatus: TabStatus }) {
  const cfg = statusConfig[tabStatus]
  const Icon = cfg.icon
  const now = new Date()
  const isOverdue = milestone.deadline && new Date(milestone.deadline) < now && milestone.status === 'pending'

  return (
    <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-3 hover:border-border/80 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-text truncate">{milestone.title}</p>
          <p className="text-xs text-muted mt-0.5">{milestone.project_title}</p>
        </div>
        <span className={`flex-shrink-0 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${cfg.color} ${cfg.bg}`}>
          <Icon className="w-3 h-3" />
          {cfg.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <p className="text-muted">Amount</p>
          <p className="text-text font-semibold">{formatINR(milestone.amount)}</p>
          <p className="text-muted/60">net: {formatINR(milestone.net_amount)}</p>
        </div>
        {milestone.deadline && (
          <div>
            <p className="text-muted">Deadline</p>
            <p className={`font-semibold ${isOverdue ? 'text-[#EF4444]' : 'text-text'}`}>
              {new Date(milestone.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
            {milestone.days_remaining != null && (
              <p className={`${isOverdue ? 'text-[#EF4444]' : milestone.days_remaining <= 3 ? 'text-amber-400' : 'text-muted/60'}`}>
                {isOverdue ? 'OVERDUE' : `${milestone.days_remaining}d left`}
              </p>
            )}
          </div>
        )}
      </div>

      {milestone.rejection_reason && (
        <div className="rounded-lg border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.06)] px-3 py-2">
          <p className="text-xs font-semibold text-[#EF4444] mb-1">Rejection Reason</p>
          <p className="text-xs text-muted">{milestone.rejection_reason}</p>
        </div>
      )}

      {milestone.submitted_at && (
        <p className="text-xs text-muted">
          Submitted: {new Date(milestone.submitted_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
        </p>
      )}

      {(tabStatus === 'pending' || tabStatus === 'rejected') && (
        <Link
          href={`/contractor/milestones/submit/${milestone.id}`}
          className="flex items-center justify-center gap-2 w-full rounded-xl border border-primary/40 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/10 transition-colors"
        >
          <Upload className="w-4 h-4" />
          {tabStatus === 'rejected' ? 'Resubmit Proof' : 'Submit Proof'}
          <ChevronRight className="w-3 h-3" />
        </Link>
      )}
    </div>
  )
}

export default function ContractorMilestones() {
  const [activeTab, setActiveTab] = useState<TabStatus>('pending')
  const { milestones, loading, error, retry } = useContractorMilestones(activeTab)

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
      {/* Tabs */}
      <div className="border-b border-border/70">
        <div className="flex gap-0 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.status}
              onClick={() => setActiveTab(tab.status)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.status ? 'text-text border-primary' : 'text-muted border-transparent hover:text-text/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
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
      ) : milestones.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-5xl mb-4">
            {activeTab === 'pending' ? '' : activeTab === 'submitted' ? '⏳' : activeTab === 'paid' ? '' : ''}
          </div>
          <p className="font-syne text-lg font-semibold text-text">
            {activeTab === 'pending' ? 'No milestones pending submission' :
             activeTab === 'submitted' ? 'No milestones awaiting approval' :
             activeTab === 'paid' ? 'No paid milestones yet' : 'No rejected milestones'}
          </p>
          <p className="mt-1 text-sm text-muted">
            {activeTab === 'pending' ? 'Your milestones will appear here once you have active projects.' :
             activeTab === 'paid' ? 'Complete milestones to earn payments.' : ''}
          </p>
          {activeTab === 'pending' && (
            <Link href="/contractor/browse" className="btn-primary mt-4 px-4 py-2 text-sm">Browse Projects</Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {milestones.map((m) => (
            <MilestoneCard key={m.id} milestone={m} tabStatus={activeTab} />
          ))}
        </div>
      )}
    </div>
  )
}
