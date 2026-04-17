'use client'

import { abbreviateAmount } from '@/lib/format'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  FileCheck,
  IndianRupee,
  ShieldAlert,
  Wallet,
} from 'lucide-react'
import { gsap, useGSAP } from '@/lib/gsap'
import { RealtimeCounter } from '@/components/ui/RealtimeCounter'

type OverviewStats = {
  released_this_month: number
  released_last_month: number
  released_trend_pct: number
  open_disputes: number
  pending_kyc: number
  urgent_kyc: number
  platform_revenue_mtd: number
  platform_revenue_last_month: number
  platform_revenue_trend_pct: number
}

type EscrowFlowPoint = {
  week: string
  funded: number
  released: number
  fees: number
}

type ProjectStatus = {
  open: number
  funded: number
  in_progress: number
  completed: number
  disputed: number
  cancelled: number
  total: number
}

type UserGrowthPoint = {
  week: string
  contractors: number
  builders: number
}

type ActivityEvent = {
  type: string
  message: string
  timestamp: string
  icon: string
  project_id?: string
  user_id?: string
}

type ActionQueueItem = {
  key: string
  label: string
  count: number
  href: string
}

type ActionQueueResponse = {
  urgent: ActionQueueItem[]
  this_week: ActionQueueItem[]
}

type BiddingTopProject = {
  id: string
  title: string
  total_bids: number
  lowest_bid: number | null
  total_amount: number
  status: string
  builder?: { full_name?: string | null } | Array<{ full_name?: string | null }> | null
}

type BiddingStats = {
  bids_today: number
  accepted_today: number
  avg_bids_per_project: number
  avg_winning_discount: number
  top_projects: BiddingTopProject[]
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

const DONUT_COLORS: Record<string, string> = {
  open: '#3B82F6',
  funded: '#F5A623',
  in_progress: '#22C55E',
  completed: '#16A34A',
  disputed: '#EF4444',
  cancelled: '#6B7280',
}

const formatMoney = (value: number) => abbreviateAmount(Number(value || 0))
const formatPct = (value: number) => `${value >= 0 ? '+' : ''}${Number(value || 0).toFixed(2)}%`

export default function AdminOverviewPage() {
  const { user } = useUser()
  const containerRef = useRef<HTMLDivElement>(null)
  const previousFirstActivityRef = useRef<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<OverviewStats | null>(null)
  const [escrowFlow, setEscrowFlow] = useState<EscrowFlowPoint[]>([])
  const [projectStatus, setProjectStatus] = useState<ProjectStatus | null>(null)
  const [userGrowth, setUserGrowth] = useState<UserGrowthPoint[]>([])
  const [activity, setActivity] = useState<ActivityEvent[]>([])
  const [queue, setQueue] = useState<ActionQueueResponse>({ urgent: [], this_week: [] })
  const [biddingStats, setBiddingStats] = useState<BiddingStats | null>(null)

  const fetchOverview = useCallback(async (initial = false) => {
    if (!user?.id) return
    if (initial) setLoading(true)

    try {
      const [statsRes, flowRes, statusRes, growthRes, activityRes, queueRes, biddingRes] = await Promise.all([
        axios.get<OverviewStats>(`${API_BASE}/admin/overview-stats`, { headers: authHeaders(user.id) }),
        axios.get<{ weeks: EscrowFlowPoint[] }>(`${API_BASE}/admin/charts/escrow-flow`, { headers: authHeaders(user.id) }),
        axios.get<ProjectStatus>(`${API_BASE}/admin/charts/project-status`, { headers: authHeaders(user.id) }),
        axios.get<{ weeks: UserGrowthPoint[] }>(`${API_BASE}/admin/charts/user-growth`, { headers: authHeaders(user.id) }),
        axios.get<{ events: ActivityEvent[] }>(`${API_BASE}/admin/activity-feed?limit=10`, { headers: authHeaders(user.id) }),
        axios.get<ActionQueueResponse & { normal?: ActionQueueItem[] }>(`${API_BASE}/admin/action-queue`, { headers: authHeaders(user.id) }),
        axios.get<BiddingStats>(`${API_BASE}/admin/bidding-stats`, { headers: authHeaders(user.id) }),
      ])

      setStats(statsRes.data)
      setEscrowFlow(flowRes.data.weeks || [])
      setProjectStatus(statusRes.data)
      setUserGrowth(growthRes.data.weeks || [])
      setActivity(activityRes.data.events || [])
      setQueue({
        urgent: queueRes.data.urgent || [],
        this_week: queueRes.data.this_week || queueRes.data.normal || [],
      })
      setBiddingStats(biddingRes.data)
    } catch (err) {
      console.error('Admin overview fetch failed:', err)
    } finally {
      if (initial) setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) return

    fetchOverview(true)
    const timer = window.setInterval(() => fetchOverview(false), 30000)
    return () => window.clearInterval(timer)
  }, [fetchOverview, user?.id])

  useEffect(() => {
    if (!activity.length) return

    const firstId = `${activity[0].type}-${activity[0].timestamp}`
    if (previousFirstActivityRef.current && previousFirstActivityRef.current !== firstId) {
      gsap.from('.feed-item:first-child', { y: -20, opacity: 0, duration: 0.4 })
    }
    previousFirstActivityRef.current = firstId
  }, [activity])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.kpi-card', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: 'power2.out' })
    gsap.fromTo('.chart-panel', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, stagger: 0.1, ease: 'power3.out' })
    gsap.fromTo('.activity-panel', { x: -18, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading] })

  const donutData = useMemo(() => {
    if (!projectStatus) return []
    const keys: Array<keyof ProjectStatus> = ['open', 'funded', 'in_progress', 'completed', 'disputed', 'cancelled']
    return keys.map((key) => ({
      name: key.replace('_', ' '),
      value: Number(projectStatus[key] || 0),
      color: DONUT_COLORS[key] || '#6B7280',
    }))
  }, [projectStatus])

  const cards = useMemo(() => {
    if (!stats) return []

    return [
      {
        title: 'Released This Month',
        value: stats.released_this_month,
        isCurrency: true,
        icon: Wallet,
        trend: formatPct(stats.released_trend_pct),
        trendUp: stats.released_trend_pct >= 0,
        sub: `Last month: ${formatMoney(stats.released_last_month)}`,
      },
      {
        title: 'Open Disputes',
        value: stats.open_disputes,
        isCurrency: false,
        icon: ShieldAlert,
        trend: 'Action needed if > 5',
        trendUp: false,
        sub: stats.open_disputes > 5 ? 'High escalation risk' : 'Within safe threshold',
        subDanger: stats.open_disputes > 5,
      },
      {
        title: 'Pending KYC',
        value: stats.pending_kyc,
        isCurrency: false,
        icon: FileCheck,
        trend: `${stats.urgent_kyc} need urgent review`,
        trendUp: false,
        sub: 'Includes pending docs + unverified contractors',
      },
      {
        title: 'Platform Revenue (MTD)',
        value: stats.platform_revenue_mtd,
        isCurrency: true,
        icon: IndianRupee,
        trend: formatPct(stats.platform_revenue_trend_pct),
        trendUp: stats.platform_revenue_trend_pct >= 0,
        sub: `Last month: ${formatMoney(stats.platform_revenue_last_month)}`,
      },
    ]
  }, [stats])

  const biddingSummary = biddingStats || {
    bids_today: 0,
    accepted_today: 0,
    avg_bids_per_project: 0,
    avg_winning_discount: 0,
    top_projects: [] as BiddingTopProject[],
  }

  if (!user || loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div ref={containerRef} className="space-y-6">
      <div className="mb-2 flex items-end justify-between">
        <div>
          <h1 className="font-syne text-3xl font-bold text-text">Platform Overview</h1>
          <p className="mt-1 text-sm text-muted">All metrics are live from Supabase-backed admin endpoints.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.title} className="kpi-card rounded-2xl border border-border/60 bg-surface p-5 shadow-sm">
              <div className="mb-4 flex items-start justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-card">
                  <Icon className="h-5 w-5 text-primary" />
                </div>
              </div>

              <p className="mb-1 text-xs uppercase tracking-wider text-muted">{card.title}</p>
              <h3 className="mb-2 font-syne text-2xl font-bold text-text">
                {card.isCurrency
                  ? <RealtimeCounter initialValue={card.value} value={card.value} prefix="₹" />
                  : <RealtimeCounter initialValue={card.value} value={card.value} />}
              </h3>

              <p className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${card.trendUp ? 'bg-green/10 text-green' : 'bg-red/10 text-red'}`}>
                {card.trendUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />} {card.trend}
              </p>
              <p className={`mt-2 text-xs ${card.subDanger ? 'text-red' : 'text-muted'}`}>{card.sub}</p>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="chart-panel rounded-2xl border border-border/60 bg-surface p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-semibold text-text">Escrow Flow</h3>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={escrowFlow} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="flowFunded" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F5A623" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#F5A623" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="flowReleased" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#22C55E" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="flowFees" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#60A5FA" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#60A5FA" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2A2A" />
                <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#888' }} />
                <YAxis hide />
                <Tooltip contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }} />
                <Area type="monotone" dataKey="funded" stroke="#F5A623" fillOpacity={1} fill="url(#flowFunded)" />
                <Area type="monotone" dataKey="released" stroke="#22C55E" fillOpacity={1} fill="url(#flowReleased)" />
                <Area type="monotone" dataKey="fees" stroke="#60A5FA" fillOpacity={1} fill="url(#flowFees)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="chart-panel rounded-2xl border border-border/60 bg-surface p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-semibold text-text">Project Status</h3>
          <div className="relative h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                  stroke="none"
                >
                  {donutData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-syne text-2xl font-bold text-text">{projectStatus?.total || 0}</span>
              <span className="text-[10px] uppercase tracking-widest text-muted">Total</span>
            </div>
          </div>
        </div>

        <div className="chart-panel rounded-2xl border border-border/60 bg-surface p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-semibold text-text">User Growth</h3>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={userGrowth} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2A2A" />
                <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#888' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#888' }} />
                <Tooltip contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }} />
                <Bar dataKey="contractors" fill="#22C55E" radius={[4, 4, 0, 0]} barSize={12} />
                <Bar dataKey="builders" fill="#F5A623" radius={[4, 4, 0, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="chart-panel rounded-2xl border border-border/60 bg-surface p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text">Bidding Activity</h3>
          <span className="text-xs text-muted">Updated live</span>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Active Bids Today</p>
            <p className="mt-2 font-syne text-2xl font-bold text-text">{biddingSummary.bids_today}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Bids Accepted Today</p>
            <p className="mt-2 font-syne text-2xl font-bold text-text">{biddingSummary.accepted_today}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Avg Bids per Project</p>
            <p className="mt-2 font-syne text-2xl font-bold text-text">{Number(biddingSummary.avg_bids_per_project || 0).toFixed(1)}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Avg Winning Discount</p>
            <p className="mt-2 font-syne text-2xl font-bold text-text">{Number(biddingSummary.avg_winning_discount || 0).toFixed(1)}%</p>
            <p className="mt-1 text-xs text-muted">below budget</p>
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-4">
          <h4 className="mb-3 text-sm font-semibold text-text">Most Active Projects (by bid count)</h4>
          {biddingSummary.top_projects.length === 0 ? (
            <p className="text-sm text-muted">No bidding activity yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border/70 text-xs uppercase tracking-wide text-muted">
                    <th className="py-2 pr-3">Project</th>
                    <th className="py-2 pr-3">Builder</th>
                    <th className="py-2 pr-3">Bids</th>
                    <th className="py-2 pr-3">Lowest Bid</th>
                    <th className="py-2 pr-3">Budget</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {biddingSummary.top_projects.map((project) => {
                    const builderName = Array.isArray(project.builder)
                      ? project.builder[0]?.full_name || 'Builder'
                      : project.builder?.full_name || 'Builder'

                    return (
                      <tr key={project.id} className="border-b border-border/70 text-text/90">
                        <td className="py-2 pr-3">{project.title}</td>
                        <td className="py-2 pr-3">{builderName}</td>
                        <td className="py-2 pr-3">{Number(project.total_bids || 0)}</td>
                        <td className="py-2 pr-3">{project.lowest_bid ? formatMoney(Number(project.lowest_bid || 0)) : '—'}</td>
                        <td className="py-2 pr-3">{formatMoney(Number(project.total_amount || 0))}</td>
                        <td className="py-2 pr-3 capitalize">{String(project.status || '').replaceAll('_', ' ')}</td>
                        <td className="py-2">
                          <Link href={`/admin/projects/${project.id}`} className="text-xs font-semibold text-primary hover:underline">
                            View →
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="activity-panel rounded-2xl border border-border/60 bg-surface shadow-sm">
          <div className="flex items-center justify-between border-b border-border/50 p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-text">
              <span className="relative inline-flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green" />
              </span>
              Live Activity Feed
            </h3>
            <span className="text-xs font-semibold text-green">Live</span>
          </div>
          <div className="max-h-[360px] space-y-3 overflow-y-auto p-5">
            {activity.length === 0 ? (
              <p className="text-sm text-muted">No recent activity yet.</p>
            ) : (
              activity.map((event, index) => (
                <div key={`${event.type}-${event.timestamp}-${index}`} className="feed-item flex items-start gap-3 rounded-xl border border-border/40 bg-card/40 p-3">
                  <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full border border-border/60 bg-card">
                    <Activity className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-text/90">{event.message}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted">
                      <Clock className="h-3 w-3" />
                      {new Date(event.timestamp).toLocaleString('en-IN', {
                        month: 'short',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="activity-panel rounded-2xl border border-border/60 bg-surface shadow-sm">
          <div className="border-b border-border/50 p-5">
            <h3 className="text-sm font-semibold text-text">Action Queue</h3>
          </div>
          <div className="max-h-[360px] space-y-6 overflow-y-auto p-5">
            <div>
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-red">URGENT</h4>
              <div className="space-y-2">
                {(queue.urgent || []).filter((item) => item.count > 0).map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    className="block rounded-lg border border-border/50 bg-card/50 px-3 py-2 text-sm text-text/90 transition-colors hover:border-primary/40 hover:text-text"
                  >
                    {item.label}
                  </Link>
                ))}
                {(queue.urgent || []).every((item) => item.count === 0) && <p className="text-xs text-muted">No urgent actions right now.</p>}
              </div>
            </div>

            <div>
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-primary">THIS WEEK</h4>
              <div className="space-y-2">
                {(queue.this_week || []).filter((item) => item.count > 0).map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    className="block rounded-lg border border-border/50 bg-card/50 px-3 py-2 text-sm text-text/90 transition-colors hover:border-primary/40 hover:text-text"
                  >
                    {item.label}
                  </Link>
                ))}
                {(queue.this_week || []).every((item) => item.count === 0) && <p className="text-xs text-muted">No weekly action items.</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
