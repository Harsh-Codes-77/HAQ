'use client'

import { abbreviateAmount } from '@/lib/format'
import { useState, useEffect, useRef, useCallback } from 'react'
import { useUser } from '@clerk/nextjs'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid,
} from 'recharts'
import {
  DollarSign, ArrowUpRight, Shield, TrendingUp, Landmark, ClipboardList,
  ChevronLeft, ChevronRight, Copy, CheckCheck, Upload, AlertCircle, Check,
  Info, FileText, Building2,
} from 'lucide-react'
import { useEscrowSummary } from '@/hooks/useEscrowSummary'
import { useProjectsEscrow } from '@/hooks/useProjectsEscrow'
import { useMonthlyCashflow } from '@/hooks/useMonthlyCashflow'
import { useTransactions, type TransactionFilters } from '@/hooks/useTransactions'
import { useTdsSummary } from '@/hooks/useTdsSummary'

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────
const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const PAYMENT_PROOF_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf', 'heic', 'heif'])
const PAYMENT_PROOF_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
])

function isSupportedPaymentProof(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase() || ''
  return PAYMENT_PROOF_MIME_TYPES.has(file.type) || PAYMENT_PROOF_EXTENSIONS.has(ext)
}

function formatINR(n: number) {
  return abbreviateAmount(Number(n || 0))
}

function fmtDate(iso: string) {
  const d = new Date(iso)
  return {
    day: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    year: d.getFullYear().toString(),
  }
}

const STATUS_BADGE: Record<string, string> = {
  open: 'bg-blue-500/15 text-blue-400',
  funded: 'bg-amber-500/15 text-amber-400',
  in_progress: 'bg-primary/15 text-primary',
  completed: 'bg-green-500/15 text-green-400',
  cancelled: 'bg-red-500/15 text-red-400',
}

const TX_TYPE_LABEL: Record<string, { label: string; cls: string }> = {
  escrow_deposit:    { label: 'Deposit',  cls: 'bg-blue-500/15 text-blue-400' },
  milestone_release: { label: 'Release',  cls: 'bg-green-500/15 text-green-400' },
  platform_fee:      { label: 'Fee',      cls: 'bg-primary/15 text-primary' },
  refund:            { label: 'Refund',   cls: 'bg-orange-500/15 text-orange-400' },
}

const TX_STATUS_BADGE: Record<string, string> = {
  completed:  'bg-green-500/15 text-green-400',
  pending:    'bg-amber-500/15 text-amber-400',
  processing: 'bg-blue-500/15 text-blue-400',
  failed:     'bg-red-500/15 text-red-400',
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  color: 'var(--text)',
  fontSize: 13,
}

// ──────────────────────────────────────────────
// Custom recharts tooltip
// ──────────────────────────────────────────────
function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div style={CHART_TOOLTIP_STYLE} className="px-3 py-2 shadow-lg">
      <p className="text-xs font-semibold text-muted mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} className="text-sm" style={{ color: p.fill }}>
          {p.name}: {formatINR(p.value)}
        </p>
      ))}
    </div>
  )
}

// ──────────────────────────────────────────────
// Copy button
// ──────────────────────────────────────────────
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <button onClick={copy}
      className="ml-2 text-xs px-2 py-0.5 rounded border border-border/70 hover:border-primary transition-colors flex items-center gap-1">
      {copied ? <><CheckCheck className="w-3 h-3 text-primary" />Copied!</> : <><Copy className="w-3 h-3" />Copy</>}
    </button>
  )
}

// ──────────────────────────────────────────────
// TAB 1 — Escrow Overview
// ──────────────────────────────────────────────
function EscrowOverviewTab({ onFundProject }: { onFundProject: (id: string) => void }) {
  const { data: summary, loading: sumLoading } = useEscrowSummary()
  const { projects, loading: projLoading } = useProjectsEscrow()
  const { months, loading: chartLoading } = useMonthlyCashflow()

  const stats = [
    { label: 'TOTAL IN ESCROW', value: formatINR(summary?.total_in_escrow ?? 0), sub: ` Secured across ${summary?.projects_count ?? 0} projects`, large: true, color: 'text-primary' },
    { label: 'TOTAL RELEASED', value: formatINR(summary?.total_released ?? 0), sub: 'Paid to contractors', large: true, color: 'text-green-400' },
    { label: 'PLATFORM FEES PAID', value: formatINR(summary?.total_fees ?? 0), sub: '2.5% per milestone', large: false, color: 'text-text' },
    { label: 'TDS DEDUCTED', value: formatINR(summary?.total_tds ?? 0), sub: 'Auto-deposited to IT Dept', large: false, color: 'text-text' },
    { label: 'NET TO CONTRACTORS', value: formatINR(summary?.net_paid ?? 0), sub: 'After fees and TDS', large: false, color: 'text-text' },
  ]

  const hasChartData = months.some(m => m.funded > 0 || m.released > 0)

  return (
    <div className="space-y-8">
      {/* Summary card */}
      <div className="rounded-xl border border-border/70 bg-card p-6" style={{ borderLeft: '4px solid var(--primary)' }}>
        {sumLoading ? (
          <div className="flex gap-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex-1 h-16 rounded-lg bg-surface animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-0 divide-x divide-border">
            {stats.map((s, i) => (
              <div key={i} className="px-4 first:pl-0 last:pr-0 summary-stat">
                <p className="text-[10px] uppercase tracking-widest text-muted mb-1">{s.label}</p>
                <p className={`font-bold ${s.large ? 'text-2xl' : 'text-lg'} ${s.color}`}>{s.value}</p>
                <p className="text-xs text-muted mt-1">{s.sub}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Project escrow cards */}
      <div>
        <h2 className="text-lg font-semibold text-text mb-1">Project Escrow Accounts</h2>
        <p className="text-sm text-muted mb-4">Each project has its own dedicated escrow balance.</p>

        {projLoading ? (
          <div className="space-y-3">
            {[...Array(2)].map((_, i) => <div key={i} className="h-40 rounded-xl bg-card animate-pulse" />)}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center">
            <Landmark className="w-10 h-10 text-muted mx-auto mb-3" />
            <p className="font-semibold text-text mb-1">No escrow accounts yet</p>
            <p className="text-sm text-muted mb-4">Post a project and fund its escrow to get started.</p>
            <Link href="/builder/projects/new" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-[#0B0F14] text-sm font-semibold">
              Post New Project →
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {projects.map((p) => {
              const pct = p.escrow_amount > 0 ? Math.min(100, Math.round((p.released / p.escrow_amount) * 100)) : 0
              return (
                <div key={p.id} className="rounded-xl border border-border/70 bg-card p-5">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-text">{p.title}</span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${STATUS_BADGE[p.status] || ''}`}>{p.status.replace('_', ' ')}</span>
                    </div>
                    <Link href={`/builder/projects/${p.id}`} className="text-xs text-muted hover:text-primary flex items-center gap-1">
                      View Project<ArrowUpRight className="w-3 h-3" />
                    </Link>
                  </div>

                  <div className="grid grid-cols-3 gap-4 mb-4">
                    <div><p className="text-[10px] uppercase text-muted mb-0.5">DEPOSITED</p><p className="text-base font-semibold text-primary">{formatINR(p.escrow_amount)}</p></div>
                    <div><p className="text-[10px] uppercase text-muted mb-0.5">RELEASED</p><p className="text-base font-semibold text-green-400">{formatINR(p.released)}</p></div>
                    <div><p className="text-[10px] uppercase text-muted mb-0.5">BALANCE</p><p className="text-base font-semibold text-text">{formatINR(p.balance)}</p></div>
                  </div>

                  <div className="mb-3">
                    <div className="flex justify-between text-xs text-muted mb-1.5">
                      <span>{p.completed_milestones}/{p.total_milestones} milestones complete</span>
                      <span>{pct}% released</span>
                    </div>
                    <div className="h-2 rounded-full bg-surface overflow-hidden">
                      <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {p.contractor_name && (
                    <p className="text-xs text-muted mb-3"> {p.contractor_name}</p>
                  )}

                  <div className="flex items-center gap-2 pt-3 border-t border-border/70 flex-wrap">
                    {p.status === 'open' && p.escrow_amount === 0 ? (
                      <button onClick={() => onFundProject(p.id)}
                        className="px-4 py-2 rounded-xl bg-primary text-[#0B0F14] text-sm font-semibold hover:opacity-90 transition-opacity">
                         Fund This Project
                      </button>
                    ) : (
                      <button onClick={() => toast('Transactions tab coming')}
                        className="px-4 py-2 rounded-xl border border-border/70 text-sm text-text hover:bg-card transition-colors">
                         View Transactions
                      </button>
                    )}
                    <button onClick={() => toast('Statement download coming soon!')}
                      className="px-4 py-2 rounded-xl border border-border/70 text-sm text-muted hover:text-text transition-colors">
                       Download Statement
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Monthly cashflow chart */}
      <div className="rounded-xl border border-border/70 bg-card p-6">
        <h2 className="text-base font-semibold text-text mb-1">Monthly Escrow Activity</h2>
        <p className="text-sm text-muted mb-5">Last 6 months</p>
        {chartLoading ? (
          <div className="h-64 bg-surface rounded-lg animate-pulse" />
        ) : !hasChartData ? (
          <div className="h-64 flex items-center justify-center text-muted text-sm">No activity yet</div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={months} barSize={24} barGap={8}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="month" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `₹${(v/100000).toFixed(0)}L`} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={55} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ paddingTop: 12, fontSize: 12 }} />
              <Bar dataKey="funded" name="Funded" fill="var(--primary)" radius={[4,4,0,0]} />
              <Bar dataKey="released" name="Released" fill="#22C55E" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────
// TAB 2 — Transaction History
// ──────────────────────────────────────────────
function TransactionHistoryTab() {
  const [filters, setFilters] = useState<TransactionFilters>({
    project_id: 'all', type: 'all', from_date: '', to_date: '', page: 1,
  })
  const [inputDates, setInputDates] = useState({ from: '', to: '' })
  const { transactions, projects, total, totalPages, loading } = useTransactions(filters)

  function applyDateFilter() {
    setFilters(f => ({ ...f, from_date: inputDates.from, to_date: inputDates.to, page: 1 }))
  }

  const totalAmount = transactions.reduce((s, t) => s + Number(t.amount), 0)
  const totalFees = transactions.reduce((s, t) => s + Number(t.platform_fee), 0)

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="rounded-xl border border-border/70 bg-card p-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase text-muted">Project</label>
          <select value={filters.project_id}
            onChange={e => setFilters(f => ({ ...f, project_id: e.target.value, page: 1 }))}
            className="h-9 px-3 rounded-lg border border-border/70 bg-surface text-sm text-text min-w-[160px]">
            <option value="all">All Projects</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase text-muted">Type</label>
          <select value={filters.type}
            onChange={e => setFilters(f => ({ ...f, type: e.target.value, page: 1 }))}
            className="h-9 px-3 rounded-lg border border-border/70 bg-surface text-sm text-text">
            <option value="all">All Types</option>
            <option value="escrow_deposit">Escrow Deposit</option>
            <option value="milestone_release">Milestone Release</option>
            <option value="platform_fee">Platform Fee</option>
            <option value="refund">Refund</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase text-muted">From</label>
          <input type="date" value={inputDates.from} onChange={e => setInputDates(d => ({ ...d, from: e.target.value }))}
            className="h-9 px-3 rounded-lg border border-border/70 bg-surface text-sm text-text" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase text-muted">To</label>
          <input type="date" value={inputDates.to} onChange={e => setInputDates(d => ({ ...d, to: e.target.value }))}
            className="h-9 px-3 rounded-lg border border-border/70 bg-surface text-sm text-text" />
        </div>
        <button onClick={applyDateFilter}
          className="h-9 px-4 rounded-lg bg-primary text-[#0B0F14] text-sm font-semibold">Search</button>
        <button onClick={() => toast('CSV export coming soon!')}
          className="ml-auto h-9 px-4 rounded-lg border border-border/70 text-sm text-muted hover:text-text transition-colors">
           Export CSV
        </button>
      </div>

      {/* Summary chips */}
      {!loading && (
        <div className="flex gap-2 flex-wrap">
          <span className="text-xs px-3 py-1 rounded-full bg-surface border border-border/70 text-muted">{total} transactions</span>
          <span className="text-xs px-3 py-1 rounded-full bg-surface border border-border/70 text-muted">Total: {formatINR(totalAmount)}</span>
          <span className="text-xs px-3 py-1 rounded-full bg-surface border border-border/70 text-muted">Fees: {formatINR(totalFees)}</span>
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface">
              <tr>
                {['Date','Type','Project','Description','Gross','TDS','Fee','Net','Status',''].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-[11px] uppercase tracking-wider text-muted font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(6)].map((_, i) => (
                  <tr key={i} className="border-t border-border/70">
                    {[...Array(9)].map((_, j) => (
                      <td key={j} className="px-4 py-3"><div className="h-4 rounded bg-surface animate-pulse" /></td>
                    ))}
                  </tr>
                ))
              ) : transactions.length === 0 ? (
                <tr><td colSpan={10} className="px-4 py-16 text-center text-muted text-sm">
                  <ClipboardList className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  No transactions yet
                </td></tr>
              ) : transactions.map((tx, i) => {
                const { day, year } = fmtDate(tx.created_at)
                const typeInfo = TX_TYPE_LABEL[tx.type] || { label: tx.type, cls: '' }
                const isRelease = tx.type === 'milestone_release'
                return (
                  <tr key={tx.id} className={`border-t border-border/70 hover:bg-primary/[0.03] transition-colors ${i % 2 === 1 ? 'bg-surface' : ''}`}>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="text-text">{day}</p><p className="text-[11px] text-muted">{year}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${typeInfo.cls}`}>{typeInfo.label}</span>
                    </td>
                    <td className="px-4 py-3 max-w-[160px]">
                      <p className="text-text truncate">{tx.project_title}</p>
                      {tx.milestone_title && <p className="text-[11px] text-muted truncate">{tx.milestone_title}</p>}
                    </td>
                    <td className="px-4 py-3 text-muted text-xs max-w-[180px]">
                      {isRelease ? `Milestone ${tx.milestone_order ?? ''} payment` : tx.type === 'escrow_deposit' ? 'Escrow funded' : 'DROITS platform fee'}
                    </td>
                    <td className="px-4 py-3 text-right text-text whitespace-nowrap">{formatINR(Number(tx.amount))}</td>
                    <td className="px-4 py-3 text-right text-muted whitespace-nowrap text-xs">{Number(tx.tds_amount) > 0 ? formatINR(Number(tx.tds_amount)) : '—'}</td>
                    <td className="px-4 py-3 text-right text-muted whitespace-nowrap text-xs">{Number(tx.platform_fee) > 0 ? formatINR(Number(tx.platform_fee)) : '—'}</td>
                    <td className={`px-4 py-3 text-right whitespace-nowrap font-semibold text-sm ${isRelease ? 'text-green-400' : 'text-text'}`}>{formatINR(Number(tx.net_amount))}</td>
                    <td className="px-4 py-3">
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${TX_STATUS_BADGE[tx.status] || ''}`}>
                        {tx.status === 'completed' ? ' Done' : tx.status.charAt(0).toUpperCase() + tx.status.slice(1)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => toast('PDF download coming soon!')} className="text-xs text-muted hover:text-primary transition-colors"> PDF</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border/70">
            <p className="text-xs text-muted">Page {filters.page} of {totalPages}</p>
            <div className="flex gap-2">
              <button disabled={filters.page <= 1}
                onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}
                className="w-8 h-8 rounded-lg border border-border/70 flex items-center justify-center disabled:opacity-40 hover:bg-card transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button disabled={filters.page >= totalPages}
                onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}
                className="w-8 h-8 rounded-lg border border-border/70 flex items-center justify-center disabled:opacity-40 hover:bg-card transition-colors">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────
// TAB 3 — TDS Records
// ──────────────────────────────────────────────
function TdsRecordsTab() {
  const now = new Date()
  const currentFYStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  const fyOptions = [0, 1, 2].map(i => {
    const s = currentFYStart - i
    return { value: `${s}-${String(s + 1).slice(-2)}`, label: `FY ${s}-${String(s + 1).slice(-2)}${i === 0 ? ' (Current)' : ''}` }
  })
  const [fy, setFy] = useState(fyOptions[0].value)
  const { contractors, totalTds, totalPayments, loading } = useTdsSummary(fy)

  return (
    <div className="space-y-6">
      {/* FY Selector */}
      <div className="flex items-center gap-3">
        <label className="text-sm text-muted">Financial Year:</label>
        <select value={fy} onChange={e => setFy(e.target.value)}
          className="h-9 px-3 rounded-lg border border-border/70 bg-card text-sm text-text">
          {fyOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {/* Summary card */}
      <div className="rounded-xl border border-border/70 bg-card p-6" style={{ borderLeft: '4px solid #3B82F6' }}>
        <p className="font-semibold text-text mb-4">Financial Year {fy}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-5">
          <div>
            <p className="text-[10px] uppercase text-muted mb-1">Total TDS Deducted</p>
            <p className="text-2xl font-bold text-blue-400">{loading ? '...' : formatINR(totalTds)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-muted mb-1">Contractors</p>
            <p className="text-2xl font-bold text-text">{loading ? '...' : contractors.length}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-muted mb-1">Payments Made</p>
            <p className="text-2xl font-bold text-text">{loading ? '...' : totalPayments}</p>
          </div>
        </div>
        <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 p-3 text-xs text-blue-300 mb-5 flex gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>TDS under Section 194C is automatically deducted by DROITS from each milestone payment. Download Form 16A certificates for each contractor below.</span>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => toast('ZIP download coming soon!')} className="px-4 py-2 rounded-xl border border-border/70 text-sm text-muted hover:text-text transition-colors"> Download All Form 16A (ZIP)</button>
          <button onClick={() => toast('PDF report coming soon!')} className="px-4 py-2 rounded-xl border border-border/70 text-sm text-muted hover:text-text transition-colors"> TDS Summary Report (PDF)</button>
        </div>
      </div>

      {/* Per-contractor table */}
      <div>
        <h2 className="text-base font-semibold text-text mb-3">TDS Deducted by Contractor — FY {fy}</h2>
        <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface">
                <tr>
                  {['Contractor','PAN Status','Total Paid','TDS Rate','TDS Amount','Form 16A'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[11px] uppercase tracking-wider text-muted font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? [...Array(3)].map((_, i) => (
                  <tr key={i} className="border-t border-border/70">
                    {[...Array(6)].map((_, j) => <td key={j} className="px-4 py-3"><div className="h-4 rounded bg-surface animate-pulse" /></td>)}
                  </tr>
                )) : contractors.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-12 text-center text-muted text-sm">
                    No TDS records for this financial year.
                  </td></tr>
                ) : contractors.map((c) => {
                  const rate = c.pan_verified ? '1%' : '20%'
                  return (
                    <tr key={c.contractor_id} className="border-t border-border/70 hover:bg-primary/[0.03] transition-colors">
                      <td className="px-4 py-3">
                        <p className="text-text">{c.contractor_name}</p>
                        <p className="text-[11px] text-muted">Individual</p>
                      </td>
                      <td className="px-4 py-3">
                        {c.pan_verified ? <span className="text-green-400 text-xs"> PAN Verified</span> : <span className="text-red-400 text-xs"> No PAN (20% TDS)</span>}
                      </td>
                      <td className="px-4 py-3 text-text">{formatINR(c.total_paid)}</td>
                      <td className="px-4 py-3"><span className={`text-sm font-semibold ${c.pan_verified ? 'text-green-400' : 'text-red-400'}`}>{rate}</span></td>
                      <td className="px-4 py-3 text-amber-400 font-semibold">{formatINR(c.tds_deducted)}</td>
                      <td className="px-4 py-3"><button onClick={() => toast('Download coming soon!')} className="text-xs text-muted hover:text-primary transition-colors border border-border/70 px-2 py-1 rounded-lg"> Download</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Info card */}
      <div className="rounded-xl border border-border/70 bg-card p-5">
        <h3 className="font-semibold text-text flex items-center gap-2 mb-3"><Info className="w-4 h-4 text-primary" /> About TDS on DROITS</h3>
        <ul className="text-sm text-muted space-y-1.5">
          {[
            'DROITS automatically deducts TDS under Section 194C when releasing milestone payments.',
            'Rate: 1% for individual/HUF contractors with valid PAN.',
            'Rate: 2% for company contractors with valid PAN.',
            'Rate: 20% if contractor has not provided PAN (strongly discouraged).',
            'DROITS deposits deducted TDS to the Income Tax Department on your behalf.',
            'Contractors can claim TDS credit in their ITR via Form 26AS.',
            'Download Form 16A certificates from this page after each quarter.',
          ].map((line, i) => <li key={i} className="flex gap-2"><span className="text-primary">•</span>{line}</li>)}
        </ul>
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────
// TAB 4 — Fund Escrow Wizard
// ──────────────────────────────────────────────
function FundEscrowTab({ preselectedProjectId }: { preselectedProjectId?: string }) {
  const { user } = useUser()
  const { projects } = useProjectsEscrow()

  const [step, setStep] = useState(1)
  const [selectedProjectId, setSelectedProjectId] = useState(preselectedProjectId || '')
  const [amount, setAmount] = useState('')
  const [utr, setUtr] = useState('')
  const [screenshotUrl, setScreenshotUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [previewUrl, setPreviewUrl] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fundableProjects = projects.filter(p => ['open', 'funded', 'in_progress'].includes(p.status))
  const selectedProject = fundableProjects.find(p => p.id === selectedProjectId)
  const needed = selectedProject ? Math.max(0, selectedProject.total_amount - selectedProject.escrow_amount) : 0
  const projectIdShort = selectedProjectId.slice(0, 8).toUpperCase()

  // Auto-fill amount when project selected
  useEffect(() => {
    if (selectedProject && needed > 0) setAmount(String(needed))
  }, [selectedProjectId])

  // Auto-select preselected
  useEffect(() => {
    if (preselectedProjectId) {
      setSelectedProjectId(preselectedProjectId)
      setStep(2)
    }
  }, [preselectedProjectId])

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!user?.id) {
      toast.error('Please wait for login to finish and try again.')
      e.target.value = ''
      return
    }

    if (!isSupportedPaymentProof(file)) {
      toast.error('Unsupported file type. Use JPEG, PNG, WebP, HEIC, or PDF.')
      e.target.value = ''
      return
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error('File too large. Maximum size is 10MB.')
      e.target.value = ''
      return
    }

    setPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : '')
    setUploading(true)
    setUploadProgress(10)
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await axios.post<{ url: string }>(`${API_BASE}/uploads/payment-proof`, form, {
        headers: authHeaders(user.id),
        onUploadProgress: (e) => setUploadProgress(Math.round((e.loaded / (e.total || 1)) * 90)),
      })
      setScreenshotUrl(res.data.url)
      setUploadProgress(100)
    } catch (e: any) {
      const message = e?.response?.data?.error || 'Upload failed. Please try again.'
      toast.error(message)
      setScreenshotUrl('')
      setPreviewUrl('')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleSubmit() {
    if (!selectedProjectId || !amount || !utr || !screenshotUrl || !confirmed) return
    setSubmitting(true)
    setError('')
    try {
      await axios.post(`${API_BASE}/payments/fund-escrow-request`,
        { project_id: selectedProjectId, amount: parseFloat(amount), utr_number: utr, screenshot_url: screenshotUrl },
        { headers: authHeaders(user?.id) },
      )
      setSuccess(true)
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Submission failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const ESCROW_BANK = process.env.NEXT_PUBLIC_ESCROW_BANK || 'HDFC Bank'
  const ESCROW_ACCOUNT = process.env.NEXT_PUBLIC_ESCROW_ACCOUNT || 'Contact support'
  const ESCROW_IFSC = process.env.NEXT_PUBLIC_ESCROW_IFSC || 'Contact support'

  if (success) return (
    <div className="text-center py-16">
      <div className="w-16 h-16 rounded-full bg-green-500/15 flex items-center justify-center mx-auto mb-4">
        <Check className="w-8 h-8 text-green-400" />
      </div>
      <h2 className="text-xl font-bold text-text mb-2">Funding Request Submitted!</h2>
      <p className="text-muted mb-1">We will verify your payment within 2 business hours.</p>
      <p className="text-sm text-muted mb-6">You'll receive a notification once verified.</p>
      <p className="text-xs font-mono bg-surface border border-border/70 px-3 py-1.5 rounded-lg inline-block mb-8">Reference: DROITS-{projectIdShort}</p>
      <div className="flex gap-3 justify-center flex-wrap">
        <button onClick={() => { setSuccess(false); setStep(1); setSelectedProjectId(''); setAmount(''); setUtr(''); setScreenshotUrl(''); setConfirmed(false) }}
          className="px-5 py-2.5 rounded-xl bg-primary text-[#0B0F14] font-semibold text-sm">
          Back to Escrow Overview
        </button>
        <Link href={`/builder/projects/${selectedProjectId}`}
          className="px-5 py-2.5 rounded-xl border border-border/70 text-sm text-text">
          View Project
        </Link>
      </div>
    </div>
  )

  return (
    <div className="max-w-2xl mx-auto">
      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        {[{n:1,label:'Select Project'},{n:2,label:'Review Amount'},{n:3,label:'Submit Payment'}].map((s, i) => (
          <div key={s.n} className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${step >= s.n ? 'bg-primary text-[#0B0F14]' : 'bg-surface border border-border/70 text-muted'}`}>{s.n}</div>
            <span className={`text-sm hidden sm:block ${step === s.n ? 'text-text font-medium' : 'text-muted'}`}>{s.label}</span>
            {i < 2 && <div className={`flex-1 h-px min-w-[24px] mx-1 ${step > s.n ? 'bg-primary' : 'bg-border'}`} />}
          </div>
        ))}
      </div>

      {/* STEP 1 */}
      {step === 1 && (
        <div className="space-y-4">
          <h2 className="text-base font-semibold text-text">Which project do you want to fund?</h2>
          {fundableProjects.length === 0 ? (
            <div className="text-center py-12 rounded-xl border border-dashed border-border bg-card">
              <ClipboardList className="w-8 h-8 text-muted mx-auto mb-3" />
              <p className="font-semibold text-text mb-1">No projects need funding</p>
              <p className="text-sm text-muted mb-4">All your projects are funded or have no budget set.</p>
              <Link href="/builder/projects/new" className="text-sm text-primary hover:underline">Post a New Project →</Link>
            </div>
          ) : (
            <div className="space-y-3">
              {fundableProjects.map(p => {
                const isFullyFunded = p.escrow_amount >= p.total_amount && p.total_amount > 0
                const isSelected = selectedProjectId === p.id
                return (
                  <button key={p.id} disabled={isFullyFunded}
                    onClick={() => setSelectedProjectId(p.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors ${isFullyFunded ? 'opacity-50 cursor-not-allowed border-border bg-card' : isSelected ? 'border-primary bg-primary/[0.06]' : 'border-border bg-card hover:border-primary/40'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-text">{p.title}</span>
                      <div className="flex items-center gap-2">
                        {isFullyFunded && <span className="text-xs text-green-400"> Fully Funded</span>}
                        <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_BADGE[p.status] || ''}`}>{p.status.replace('_', ' ')}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-muted">
                      <span>Budget: <span className="text-primary font-semibold">{formatINR(p.total_amount)}</span></span>
                      <span>Funded: <span className="text-text">{formatINR(p.escrow_amount)}</span></span>
                      <span>Needs: <span className={needed > 0 ? 'text-red-400 font-semibold' : 'text-green-400 font-semibold'}>{formatINR(Math.max(0, p.total_amount - p.escrow_amount))}</span></span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
          <div className="flex justify-end pt-2">
            <button disabled={!selectedProjectId}
              onClick={() => setStep(2)}
              className="px-6 py-2.5 rounded-xl bg-primary text-[#0B0F14] text-sm font-semibold disabled:opacity-40">
              Next →
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 */}
      {step === 2 && selectedProject && (
        <div className="space-y-5">
          <div className="rounded-xl border border-border/70 bg-surface p-3 flex items-center justify-between">
            <div>
              <p className="font-semibold text-text text-sm">{selectedProject.title}</p>
              <p className="text-xs text-muted">Budget {formatINR(selectedProject.total_amount)} • Funded {formatINR(selectedProject.escrow_amount)}</p>
            </div>
            <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_BADGE[selectedProject.status] || ''}`}>{selectedProject.status.replace('_', ' ')}</span>
          </div>

          <div className="rounded-xl border border-border/70 bg-card p-6 space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-muted">Project Budget</span><span className="text-text">{formatINR(selectedProject.total_amount)}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-muted">Currently Funded</span><span className="text-text">{formatINR(selectedProject.escrow_amount)}</span>
              </div>
              <div className="border-t border-border/70 pt-2 flex justify-between">
                <span className="text-sm text-muted">Remaining to Fund</span>
                <span className="text-lg font-bold text-primary">{formatINR(needed)}</span>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted mb-1 block">Amount to Fund</label>
              <div className="flex items-center border border-border/70 rounded-xl bg-surface overflow-hidden">
                <span className="px-3 text-muted text-sm">₹</span>
                <input type="number" value={amount} onChange={e => setAmount(e.target.value)}
                  min={10000} max={needed || undefined}
                  className="flex-1 bg-transparent py-2.5 pr-3 text-text text-sm outline-none" />
              </div>
              {amount && <p className="text-xs text-muted mt-1">You are funding: <span className="text-primary font-semibold">{formatINR(parseFloat(amount) || 0)}</span></p>}
            </div>
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-3 text-xs text-amber-300 flex gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Fund the complete remaining amount ({formatINR(needed)}) to activate your project. Partial funding is allowed but the project stays inactive until fully funded.</span>
            </div>
          </div>

          <div className="flex gap-3 justify-between">
            <button onClick={() => setStep(1)} className="px-5 py-2.5 rounded-xl border border-border/70 text-sm text-muted hover:text-text">← Back</button>
            <button disabled={!amount || parseFloat(amount) < 10000}
              onClick={() => setStep(3)}
              className="px-6 py-2.5 rounded-xl bg-primary text-[#0B0F14] text-sm font-semibold disabled:opacity-40">
              Next: Payment Instructions →
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 */}
      {step === 3 && selectedProject && (
        <div className="space-y-5">
          {/* Bank details */}
          <div className="rounded-xl border border-border/70 bg-card p-5" style={{ borderLeft: '4px solid var(--primary)' }}>
            <h3 className="font-semibold text-text mb-1">Transfer funds to DROITS Escrow Account</h3>
            <p className="text-xs text-muted mb-4">Use NEFT, RTGS, or IMPS from your bank account.</p>
            <div className="font-mono text-xs space-y-2.5 bg-surface rounded-xl p-4 border border-border/70">
              {[
                ['Account Name', 'DROITS Private Limited — Escrow A/c'],
                ['Bank', ESCROW_BANK],
                ['Account Number', ESCROW_ACCOUNT],
                ['IFSC Code', ESCROW_IFSC],
                ['Account Type', 'Current Account'],
                ['Reference', `DROITS-${projectIdShort}`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center gap-2 flex-wrap">
                  <span className="text-muted w-32 shrink-0">{k}:</span>
                  <span className="text-text font-medium">{v}</span>
                  <CopyButton text={v} />
                </div>
              ))}
            </div>
            <div className="mt-4 text-center">
              <p className="text-xs text-muted mb-1">Amount to transfer</p>
              <p className="text-2xl font-bold text-primary">{formatINR(parseFloat(amount) || 0)}</p>
            </div>
          </div>

          {/* Confirmation form */}
          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted mb-1 block">UTR / Transaction Reference Number <span className="text-red-400">*</span></label>
              <input type="text" value={utr} onChange={e => setUtr(e.target.value)}
                placeholder="e.g. HDFC2026012800123456"
                className="w-full h-10 px-3 rounded-xl border border-border/70 bg-surface text-sm text-text outline-none focus:border-primary transition-colors" />
              <p className="text-[11px] text-muted mt-1">The 12-22 digit reference from your bank transfer</p>
            </div>

            <div>
              <label className="text-xs text-muted mb-1 block">Payment Screenshot <span className="text-red-400">*</span></label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${screenshotUrl ? 'border-primary/50 bg-primary/5' : 'border-border bg-surface hover:border-primary/40'}`}>
                {previewUrl ? (
                  <img src={previewUrl} alt="Preview" className="max-h-32 mx-auto rounded-lg object-cover" />
                ) : (
                  <>
                    <Upload className="w-6 h-6 text-muted mx-auto mb-2" />
                    <p className="text-sm text-muted"> Drop screenshot here or click to browse</p>
                    <p className="text-xs text-muted mt-1">JPEG, PNG, WebP, HEIC, PDF — max 10MB</p>
                  </>
                )}
                {uploading && (
                  <div className="mt-3">
                    <div className="h-1.5 bg-border rounded-full overflow-hidden">
                      <div className="h-full bg-primary transition-all rounded-full" style={{ width: `${uploadProgress}%` }} />
                    </div>
                    <p className="text-xs text-muted mt-1">Uploading... {uploadProgress}%</p>
                  </div>
                )}
              </div>
              <input ref={fileInputRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={handleFileUpload} />
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-primary" />
              <span className="text-xs text-muted leading-relaxed">
                I confirm that I have transferred <span className="text-primary font-semibold">{formatINR(parseFloat(amount) || 0)}</span> to the DROITS Escrow Account with reference <span className="font-mono text-text">DROITS-{projectIdShort}</span>. I understand that DROITS will verify this payment within 2 business hours.
              </span>
            </label>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-400 flex gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />{error}
              </div>
            )}
          </div>

          <div className="flex gap-3 justify-between">
            <button onClick={() => setStep(2)} className="px-5 py-2.5 rounded-xl border border-border/70 text-sm text-muted hover:text-text">← Back</button>
            <button
              disabled={!utr || utr.length < 8 || !screenshotUrl || !confirmed || submitting || uploading}
              onClick={handleSubmit}
              className="px-6 py-2.5 rounded-xl bg-primary text-[#0B0F14] text-sm font-semibold disabled:opacity-40">
              {submitting ? 'Submitting...' : 'Submit for Verification →'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ──────────────────────────────────────────────
// MAIN PAGE
// ──────────────────────────────────────────────
const TABS = [
  { id: 'escrow',       label: ' Escrow Overview' },
  { id: 'transactions', label: ' Transaction History' },
  { id: 'tds',          label: ' TDS Records' },
  { id: 'fund',         label: ' Fund Escrow' },
]

export default function PaymentsPage() {
  const [activeTab, setActiveTab] = useState('escrow')
  const [fundProjectId, setFundProjectId] = useState<string | undefined>()

  // Sync tab with URL hash
  useEffect(() => {
    const hash = window.location.hash.replace('#', '')
    if (TABS.find(t => t.id === hash)) setActiveTab(hash)
  }, [])

  function switchTab(id: string) {
    setActiveTab(id)
    window.history.replaceState(null, '', `#${id}`)
  }

  function handleFundProject(id: string) {
    setFundProjectId(id)
    switchTab('fund')
  }

  return (
    <div className="fade-up space-y-6">
      {/* Tab nav */}
      <div className="flex border-b border-border/70 overflow-x-auto">
        {TABS.map(tab => (
          <button key={tab.id}
            onClick={() => switchTab(tab.id)}
            className={`px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px ${
              activeTab === tab.id
                ? 'text-primary border-primary'
                : 'text-muted border-transparent hover:text-text'
            }`}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab panels */}
      <div className="tab-panel">
        {activeTab === 'escrow'       && <EscrowOverviewTab onFundProject={handleFundProject} />}
        {activeTab === 'transactions' && <TransactionHistoryTab />}
        {activeTab === 'tds'          && <TdsRecordsTab />}
        {activeTab === 'fund'         && <FundEscrowTab preselectedProjectId={fundProjectId} />}
      </div>
    </div>
  )
}
