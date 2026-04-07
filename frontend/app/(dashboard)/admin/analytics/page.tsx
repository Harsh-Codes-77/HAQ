'use client'

import { abbreviateAmount } from '@/lib/format'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import toast from 'react-hot-toast'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BarChart3, Download, RefreshCcw } from 'lucide-react'
import { gsap, useGSAP } from '@/lib/gsap'
import { AdminGuard } from '@/components/ui/AdminGuard'

type Period = '7d' | '30d' | '90d' | 'year'

type PlatformPoint = {
  label: string
  new_users: number
  new_projects: number
  escrow_funded: number
  revenue: number
}

type RevenuePoint = {
  label: string
  platform_fees: number
  tds_collected: number
}

type UserPoint = {
  label: string
  builders: number
  contractors: number
}

type DisputePoint = {
  label: string
  dispute_rate: number
}

type CityPoint = {
  city: string
  projects: number
  contractors: number
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

const formatMoney = (value: number) => abbreviateAmount(Number(value || 0))

export default function AdminAnalyticsPage() {
  const { user } = useUser()
  const containerRef = useRef<HTMLDivElement>(null)

  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<Period>('30d')
  const [platformOverview, setPlatformOverview] = useState<PlatformPoint[]>([])
  const [revenueData, setRevenueData] = useState<RevenuePoint[]>([])
  const [usersData, setUsersData] = useState<UserPoint[]>([])
  const [disputeData, setDisputeData] = useState<DisputePoint[]>([])
  const [topCities, setTopCities] = useState<CityPoint[]>([])

  const fetchAnalytics = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)

    try {
      const [overviewRes, revenueRes, usersRes, disputeRes, citiesRes] = await Promise.all([
        axios.get<{ points: PlatformPoint[] }>(`${API_BASE}/admin/analytics/platform-overview`, {
          headers: authHeaders(user.id),
          params: { period },
        }),
        axios.get<{ points: RevenuePoint[] }>(`${API_BASE}/admin/analytics/revenue`, {
          headers: authHeaders(user.id),
          params: { period },
        }),
        axios.get<{ points: UserPoint[] }>(`${API_BASE}/admin/analytics/users`, {
          headers: authHeaders(user.id),
          params: { period },
        }),
        axios.get<{ points: DisputePoint[] }>(`${API_BASE}/admin/analytics/dispute-rate`, {
          headers: authHeaders(user.id),
          params: { period },
        }),
        axios.get<{ cities: CityPoint[] }>(`${API_BASE}/admin/analytics/top-cities`, {
          headers: authHeaders(user.id),
        }),
      ])

      setPlatformOverview(overviewRes.data.points || [])
      setRevenueData(revenueRes.data.points || [])
      setUsersData(usersRes.data.points || [])
      setDisputeData(disputeRes.data.points || [])
      setTopCities(citiesRes.data.cities || [])
    } catch (err) {
      console.error('Failed to fetch admin analytics:', err)
      toast.error('Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }, [period, user?.id])

  useEffect(() => {
    fetchAnalytics()
  }, [fetchAnalytics])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.metric-card', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.08, ease: 'power2.out' })
    gsap.fromTo('.chart-panel', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.1, ease: 'power3.out' })
  }, { scope: containerRef, dependencies: [loading] })

  const summary = useMemo(() => {
    const totalEscrow = platformOverview.reduce((sum, row) => sum + Number(row.escrow_funded || 0), 0)
    const totalRevenue = revenueData.reduce((sum, row) => sum + Number(row.platform_fees || 0), 0)
    const totalUsers = usersData.reduce((sum, row) => sum + Number(row.builders || 0) + Number(row.contractors || 0), 0)
    const avgDisputeRate = disputeData.length
      ? disputeData.reduce((sum, row) => sum + Number(row.dispute_rate || 0), 0) / disputeData.length
      : 0

    return {
      totalEscrow,
      totalRevenue,
      totalUsers,
      avgDisputeRate,
    }
  }, [platformOverview, revenueData, usersData, disputeData])

  const cityChartData = useMemo(() => {
    return (topCities || []).slice(0, 8).map((row) => ({
      city: row.city,
      total: Number(row.projects || 0) + Number(row.contractors || 0),
      projects: Number(row.projects || 0),
      contractors: Number(row.contractors || 0),
    }))
  }, [topCities])

  const exportCsv = () => {
    const rows: Array<Record<string, unknown>> = [
      ...platformOverview.map((row) => ({ section: 'platform_overview', ...row })),
      ...revenueData.map((row) => ({ section: 'revenue', ...row })),
      ...usersData.map((row) => ({ section: 'users', ...row })),
      ...disputeData.map((row) => ({ section: 'dispute_rate', ...row })),
      ...topCities.map((row) => ({ section: 'top_cities', ...row })),
    ]

    if (!rows.length) {
      toast.error('No analytics data to export')
      return
    }

    const keys = Array.from(new Set(rows.flatMap((row) => Object.keys(row))))
    const escapeCsv = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const csv = [
      keys.join(','),
      ...rows.map((row) => keys.map((key) => escapeCsv(row[key])).join(',')),
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `admin-analytics-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success('Analytics CSV exported')
  }

  return (
    <AdminGuard allowedRoles={['super_admin', 'finance']}>
      <div ref={containerRef} className="space-y-6">
        <div className="border-b border-border/50 pb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-1 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">
                <BarChart3 className="w-4 h-4 text-blue-500" />
              </div>
              <span className="text-xs font-mono font-semibold text-blue-500 uppercase tracking-widest">Platform Telemetry</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">Analytics Dashboard</h1>
            <p className="text-muted text-sm mt-1">Live analytics sourced from split admin endpoints.</p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as Period)}
              className="px-3 py-2 rounded-xl bg-card border border-border/50 text-sm text-text"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="year">This year</option>
            </select>
            <button
              onClick={fetchAnalytics}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border/50 bg-card text-sm font-semibold text-text hover:border-primary/40"
            >
              <RefreshCcw className="w-4 h-4" /> Refresh
            </button>
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-bg text-sm font-semibold hover:bg-primary/90"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="metric-card bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase tracking-wider text-muted mb-2">Escrow Funded</p>
                <p className="font-syne text-2xl font-bold text-text">{formatMoney(summary.totalEscrow)}</p>
              </div>
              <div className="metric-card bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase tracking-wider text-muted mb-2">Platform Fees</p>
                <p className="font-syne text-2xl font-bold text-green">{formatMoney(summary.totalRevenue)}</p>
              </div>
              <div className="metric-card bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase tracking-wider text-muted mb-2">New Users</p>
                <p className="font-syne text-2xl font-bold text-text">{summary.totalUsers.toLocaleString('en-IN')}</p>
              </div>
              <div className="metric-card bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase tracking-wider text-muted mb-2">Avg Dispute Rate</p>
                <p className="font-syne text-2xl font-bold text-red">{summary.avgDisputeRate.toFixed(2)}%</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-text mb-4">Platform Overview</h3>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={platformOverview}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2A2A" />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }} />
                      <Area type="monotone" dataKey="escrow_funded" stroke="#F5A623" fill="#F5A62333" />
                      <Area type="monotone" dataKey="revenue" stroke="#22C55E" fill="#22C55E33" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-text mb-4">Revenue vs TDS</h3>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2A2A" />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }} />
                      <Bar dataKey="platform_fees" fill="#22C55E" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="tds_collected" fill="#60A5FA" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-text mb-4">User Growth</h3>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={usersData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2A2A" />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }} />
                      <Bar dataKey="builders" fill="#F5A623" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="contractors" fill="#22C55E" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-text mb-4">Dispute Rate Trend</h3>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={disputeData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2A2A" />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }} />
                      <Line type="monotone" dataKey="dispute_rate" stroke="#EF4444" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-text mb-4">Top Cities</h3>
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cityChartData} layout="vertical" margin={{ left: 20, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#2A2A2A" />
                    <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} />
                    <YAxis dataKey="city" type="category" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#888' }} width={80} />
                    <Tooltip contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }} />
                    <Bar dataKey="projects" fill="#F5A623" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="contractors" fill="#22C55E" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminGuard>
  )
}
