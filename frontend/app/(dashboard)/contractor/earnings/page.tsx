'use client'

import { abbreviateAmount } from '@/lib/format'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'
import { gsap } from '@/lib/gsap'
import { IndianRupee, TrendingUp, Clock, CircleDollarSign } from 'lucide-react'
import { useContractorEarnings } from '@/hooks/useContractorEarnings'
import { useTransactions } from '@/hooks/useTransactions'
import { ContractorTDSTab } from '@/components/tds/ContractorTDSTab'

const DEFAULT_TX_FILTERS = {
  project_id: 'all',
  type: 'all',
  from_date: '',
  to_date: '',
  page: 1,
}

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))
const tabs = ['Earnings Overview', 'Payment History', 'Pending Payments', 'TDS & Tax'] as const
type Tab = typeof tabs[number]

export default function ContractorEarnings() {
  const [activeTab, setActiveTab] = useState<Tab>('Earnings Overview')
  const { data, loading, error, retry } = useContractorEarnings()
  const { transactions, loading: loadingTx } = useTransactions(DEFAULT_TX_FILTERS)

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.earnings-card', { y: 20, opacity: 0, duration: 0.4, stagger: 0.1, delay: 0.1 })
    })
    return () => ctx.revert()
  }, [data])

  if (error) {
    return (
      <div className="page-content">
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-sm text-[#EF4444] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button onClick={retry} className="rounded-md border border-[rgba(239,68,68,0.4)] px-3 py-1.5 text-xs font-semibold hover:bg-[rgba(239,68,68,0.12)]">
            Retry
          </button>
        </div>
      </div>
    )
  }

  const completedTx = (transactions || []).filter((t: any) => t.type === 'milestone_release' && t.status === 'completed')
  const pendingTx = (transactions || []).filter((t: any) => t.type === 'milestone_release' && t.status !== 'completed')

  return (
    <div className="page-content space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-border/70 bg-card p-5">
                <div className="h-3 w-20 animate-pulse rounded bg-border mb-3" />
                <div className="h-8 w-28 animate-pulse rounded bg-border" />
              </div>
            ))
          : [
              {
                label: 'Total Earned', value: formatINR(data?.total_earned || 0),
                sub: `+${formatINR(data?.this_month_earned || 0)} this month`,
                color: 'text-[#22C55E]', icon: IndianRupee,
              },
              {
                label: 'This Month', value: formatINR(data?.this_month_earned || 0),
                sub: 'net after fees', color: 'text-primary', icon: TrendingUp,
              },
              {
                label: 'Pending Release', value: formatINR(data?.pending_release || 0),
                sub: 'awaiting builder approval', color: 'text-amber-400', icon: Clock,
              },
              {
                label: 'TDS Deducted', value: formatINR(data?.tds_deducted || 0),
                sub: '1% TDS on each release', color: 'text-muted', icon: CircleDollarSign,
              },
            ].map((card, i) => {
              const Icon = card.icon
              return (
                <div key={i} className="earnings-card rounded-2xl border border-border/70 bg-card p-5">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs uppercase tracking-[0.14em] text-muted">{card.label}</p>
                    <Icon className="w-4 h-4 text-muted/60" />
                  </div>
                  <p className={`font-syne text-2xl font-bold ${card.color}`}>{card.value}</p>
                  <p className="mt-1 text-xs text-muted">{card.sub}</p>
                </div>
              )
            })}
      </div>

      {/* Tabs */}
      <div className="border-b border-border/70">
        <div className="flex gap-0">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab
                  ? 'text-text border-primary'
                  : 'text-muted border-transparent hover:text-text/80'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'Earnings Overview' && (
        <div className="space-y-6">
          {/* Monthly Chart */}
          <div className="rounded-2xl border border-border/70 bg-card p-5">
            <h3 className="text-sm font-semibold text-text mb-4">Monthly Earnings (Last 6 Months)</h3>
            {loading ? (
              <div className="h-48 animate-pulse rounded bg-border" />
            ) : (data?.months || []).every(m => m.earnings === 0) ? (
              <div className="h-48 flex items-center justify-center text-center">
                <div>
                  <p className="text-muted text-sm">No earnings yet</p>
                  <p className="text-muted/60 text-xs mt-1">Complete milestones to start earning</p>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={data?.months || []} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9BA3AF' }} />
                  <YAxis tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11, fill: '#9BA3AF' }} />
                  <Tooltip
                    formatter={(v) => [formatINR(Number(v || 0)), 'Earnings']}
                    labelFormatter={(l) => `Month: ${l}`}
                    contentStyle={{ background: '#161B22', border: '1px solid #30363D', borderRadius: 8 }}
                    labelStyle={{ color: '#E6EDF3', fontWeight: 600 }}
                  />
                  <Bar dataKey="earnings" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Per-project breakdown */}
          {(data?.project_breakdown || []).length > 0 && (
            <div className="rounded-2xl border border-border/70 bg-card overflow-hidden">
              <div className="px-5 py-4 border-b border-border/70">
                <h3 className="text-sm font-semibold text-text">Project Breakdown</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px]">
                  <thead>
                    <tr className="text-[11px] uppercase tracking-[0.12em] text-muted border-b border-border/70">
                      <th className="px-5 py-3 text-left">Project</th>
                      <th className="px-5 py-3 text-right">Contract Value</th>
                      <th className="px-5 py-3 text-right">Received</th>
                      <th className="px-5 py-3 text-right">Pending</th>
                      <th className="px-5 py-3 text-left">Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.project_breakdown.map((p) => {
                      const pct = p.total_value > 0 ? Math.round((p.received / p.total_value) * 100) : 0
                      return (
                        <tr key={p.project_id} className="border-b border-border/40 hover:bg-card">
                          <td className="px-5 py-4 text-sm text-text">{p.project_title}</td>
                          <td className="px-5 py-4 text-sm text-right text-muted">{formatINR(p.total_value)}</td>
                          <td className="px-5 py-4 text-sm text-right text-[#22C55E] font-semibold">{formatINR(p.received)}</td>
                          <td className="px-5 py-4 text-sm text-right text-amber-400">{formatINR(p.pending)}</td>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-2">
                              <div className="w-20 h-1.5 rounded-full bg-border overflow-hidden">
                                <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="text-xs text-muted">{pct}%</span>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'Payment History' && (
        <div className="rounded-2xl border border-border/70 bg-card overflow-hidden">
          <div className="px-5 py-4 border-b border-border/70">
            <h3 className="text-sm font-semibold text-text">Completed Payments</h3>
          </div>
          {loadingTx ? (
            <div className="p-5 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-border" />
              ))}
            </div>
          ) : completedTx.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="text-4xl"></p>
              <p className="mt-3 text-sm text-muted">No payments received yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px]">
                <thead>
                  <tr className="text-[11px] uppercase tracking-[0.12em] text-muted border-b border-border/70">
                    <th className="px-5 py-3 text-left">Date</th>
                    <th className="px-5 py-3 text-left">Description</th>
                    <th className="px-5 py-3 text-right">Gross</th>
                    <th className="px-5 py-3 text-right">Net Received</th>
                    <th className="px-5 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {completedTx.map((tx: any) => (
                    <tr key={tx.id} className="border-b border-border/40 hover:bg-card">
                      <td className="px-5 py-4 text-xs text-muted">{new Date(tx.created_at).toLocaleDateString('en-IN')}</td>
                      <td className="px-5 py-4 text-sm text-text">Milestone payment</td>
                      <td className="px-5 py-4 text-sm text-right text-text">{formatINR(tx.amount)}</td>
                      <td className="px-5 py-4 text-sm text-right font-semibold text-[#22C55E]">{formatINR(tx.net_amount)}</td>
                      <td className="px-5 py-4 text-center">
                        <span className="rounded-full bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)] px-2.5 py-1 text-xs font-semibold text-[#22C55E]">
                          Paid
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'Pending Payments' && (
        <div className="rounded-2xl border border-border/70 bg-card overflow-hidden">
          <div className="px-5 py-4 border-b border-border/70">
            <h3 className="text-sm font-semibold text-text">Pending Releases</h3>
          </div>
          {pendingTx.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="text-4xl"></p>
              <p className="mt-3 text-sm text-muted">No pending payments</p>
              <p className="mt-1 text-xs text-muted">Submit milestones to request payment</p>
              <Link href="/contractor/milestones" className="btn-primary mt-4 px-4 py-2 text-sm">Go to Milestones</Link>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {pendingTx.map((tx: any) => (
                <div key={tx.id} className="px-5 py-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-text">Milestone payment</p>
                    <p className="text-xs text-muted mt-0.5">{new Date(tx.created_at).toLocaleDateString('en-IN')}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-amber-400">{formatINR(tx.net_amount)}</p>
                    <span className="text-[10px] text-muted">awaiting approval</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'TDS & Tax' && <ContractorTDSTab />}
    </div>
  )
}
