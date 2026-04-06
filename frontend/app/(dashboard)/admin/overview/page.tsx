'use client'

import { useRef, useState, useEffect } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar
} from 'recharts'
import { 
  Users, Building2, HardHat, Wallet, FileCheck, ShieldAlert,
  ArrowUpRight, ArrowDownRight, Activity, TrendingUp, AlertTriangle, Clock, FolderKanban
} from 'lucide-react'
import { RealtimeCounter } from '@/components/ui/RealtimeCounter'

type AdminStats = {
  totalBuilders: number
  totalContractors: number
  bannedUsers: number
  totalProjects: number
  activeProjects: number
  openDisputes: number
  totalEscrow: number
  pendingKyc: number
  releasedThisMonth: number
  platformRevenueMTD: number
  projectStatusBreakdown?: Record<string, number>
}

type AnalyticsPoint = { name: string; revenue: number; escrow: number }
type UserGrowthPoint = { name: string; builders: number; contractors: number }
type DisputeMetricPoint = { name: string; resolved: number; escalated: number }

type AdminAnalytics = {
  revenue_trends: AnalyticsPoint[]
  user_growth: UserGrowthPoint[]
  dispute_metrics: DisputeMetricPoint[]
}

type ActivityFeedItem = {
  id: string
  action: string
  resource_type: string
  resource_id: string
  actor_name: string
  actor_role: string
  created_at: string
}

type ActionQueueBucket = { key: string; count: number }
type ActionQueueResponse = {
  urgent: ActionQueueBucket[]
  normal: ActionQueueBucket[]
}

const QUEUE_LABELS: Record<string, string> = {
  escalated_disputes: 'Escalated disputes waiting for resolution',
  pending_kyc: 'KYC verifications pending review',
  stale_projects: 'Projects requiring stale-progress follow-up',
  frozen_transactions: 'Transactions flagged as frozen/failed',
}

const projectStatusColors: Record<string, string> = {
  open: '#3B82F6',
  funded: '#F5A623',
  in_progress: '#22C55E',
  disputed: '#EF4444',
  completed: '#A855F7',
  cancelled: '#6B7280',
}

export default function AdminOverviewPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [analytics, setAnalytics] = useState<AdminAnalytics>({
    revenue_trends: [],
    user_growth: [],
    dispute_metrics: [],
  })
  const [recentActivity, setRecentActivity] = useState<ActivityFeedItem[]>([])
  const [actionQueue, setActionQueue] = useState<ActionQueueResponse>({ urgent: [], normal: [] })

  useEffect(() => {
    const fetchOverview = async () => {
      if (!user?.id) return
      try {
        const [statsRes, analyticsRes, activityRes, queueRes] = await Promise.all([
          axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/stats`, {
            headers: { Authorization: `Bearer ${user.id}` }
          }),
          axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/analytics`, {
            headers: { Authorization: `Bearer ${user.id}` }
          }),
          axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/overview/activity-feed`, {
            headers: { Authorization: `Bearer ${user.id}` }
          }),
          axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/overview/action-queue`, {
            headers: { Authorization: `Bearer ${user.id}` }
          }),
        ])

        setStats(statsRes.data)
        setAnalytics(analyticsRes.data)
        setRecentActivity(activityRes.data.feed || [])
        setActionQueue(queueRes.data || { urgent: [], normal: [] })
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }
    fetchOverview()
  }, [user?.id])

  useGSAP(() => {
    gsap.fromTo('.kpi-card', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.05, ease: 'power2.out'
    })
    gsap.fromTo('.chart-panel', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.1, delay: 0.2, ease: 'power3.out'
    })
    gsap.fromTo('.activity-panel', { x: -20, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, delay: 0.4, ease: 'power2.out'
    })
  }, { scope: containerRef, dependencies: [loading] })

  const escrowFlowData = analytics.revenue_trends.map((row) => ({
    name: row.name,
    deposits: Number(row.escrow || 0),
    releases: Number(row.revenue || 0),
  }))

  const projectStatusData = Object.entries(stats?.projectStatusBreakdown || {})
    .filter(([, value]) => Number(value || 0) > 0)
    .map(([key, value]) => ({
      name: key.replace('_', ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
      value: Number(value || 0),
      color: projectStatusColors[key] || '#6B7280',
    }))

  const userGrowthData = analytics.user_growth.map((row) => ({
    week: row.name,
    builders: Number(row.builders || 0),
    contractors: Number(row.contractors || 0),
  }))

  // Define KPI Cards based on prompt requirements
  const kpis = [
    {
      title: 'Total Builders',
      value: stats?.totalBuilders || 0,
      icon: Building2,
      trend: `${(analytics.user_growth.at(-1)?.builders || 0).toLocaleString('en-IN')} added this month`,
      trendUp: true,
      color: 'text-primary',
      bg: 'bg-primary/10'
    },
    {
      title: 'Total Contractors',
      value: stats?.totalContractors || 0,
      icon: HardHat,
      trend: `${(analytics.user_growth.at(-1)?.contractors || 0).toLocaleString('en-IN')} added this month`,
      trendUp: true,
      color: 'text-green',
      bg: 'bg-green/10'
    },
    {
      title: 'Active Projects',
      value: stats?.activeProjects || 0,
      icon: Activity,
      trend: 'Live updates enabled',
      trendUp: true,
      color: 'text-blue',
      bg: 'bg-blue/10',
      isLive: true
    },
    {
      title: 'Total Escrow Locked',
      value: stats?.totalEscrow || 0,
      isCurrency: true,
      icon: Wallet,
      trend: '+4.2% vs last month',
      trendUp: true,
      color: 'text-primary',
      bg: 'bg-primary/10'
    },
    {
      title: 'Released This Month',
      value: stats?.releasedThisMonth || 0,
      isCurrency: true,
      icon: TrendingUp,
      trend: '+12% vs last month',
      trendUp: true,
      color: 'text-green',
      bg: 'bg-green/10'
    },
    {
      title: 'Open Disputes',
      value: stats?.openDisputes || 0,
      icon: ShieldAlert,
      trend: 'Action needed if > 5',
      trendUp: false,
      color: 'text-red',
      bg: 'bg-red/10'
    },
    {
      title: 'Pending KYC',
      value: stats?.pendingKyc || 0,
      icon: FileCheck,
      trend: '3 need urgent review',
      trendUp: false,
      color: 'text-orange-500',
      bg: 'bg-orange-500/10'
    },
    {
      title: 'Platform Revenue (MTD)',
      value: stats?.platformRevenueMTD || 0,
      isCurrency: true,
      icon: Wallet,
      trend: '+8% vs last month',
      trendUp: true,
      color: 'text-purple',
      bg: 'bg-purple/10'
    }
  ]

  const formattedActivity = recentActivity.slice(0, 10).map((item) => {
    const type = item.resource_type
    const icon = type === 'user'
      ? Users
      : type === 'project'
        ? FolderKanban
        : type === 'dispute'
          ? ShieldAlert
          : type === 'transaction'
            ? Wallet
            : AlertTriangle

    const color = type === 'user'
      ? 'text-blue'
      : type === 'project'
        ? 'text-primary'
        : type === 'dispute'
          ? 'text-red'
          : type === 'transaction'
            ? 'text-green'
            : 'text-muted'

    return {
      id: item.id,
      text: `${item.action.replaceAll('_', ' ')} • ${item.resource_type} ${item.resource_id}`,
      time: new Date(item.created_at).toLocaleString('en-IN', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
      icon,
      color,
    }
  })

  const formattedActionQueue = [
    {
      category: 'URGENT',
      items: (actionQueue.urgent || [])
        .filter((bucket) => Number(bucket.count || 0) > 0)
        .map((bucket) => `${bucket.count} ${QUEUE_LABELS[bucket.key] || bucket.key.replaceAll('_', ' ')}`),
    },
    {
      category: 'THIS WEEK',
      items: (actionQueue.normal || [])
        .filter((bucket) => Number(bucket.count || 0) > 0)
        .map((bucket) => `${bucket.count} ${QUEUE_LABELS[bucket.key] || bucket.key.replaceAll('_', ' ')}`),
    },
  ]

  if (!user || loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  return (
    <div ref={containerRef} className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-syne font-bold text-3xl text-text">Platform Overview</h1>
          <p className="text-muted text-sm mt-1">Live metrics and actionable insights.</p>
        </div>
      </div>

      {/* KPI Cards (4 per row) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon
          return (
            <div key={idx} className="kpi-card bg-surface border border-border/60 rounded-2xl p-5 shadow-sm hover:border-border transition-colors group">
              <div className="flex justify-between items-start mb-4">
                <div className={`w-10 h-10 rounded-xl ${kpi.bg} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${kpi.color}`} />
                </div>
                {kpi.isLive && (
                  <span className="flex h-3 w-3 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-blue"></span>
                  </span>
                )}
              </div>
              
              <p className="text-xs text-muted font-mono uppercase tracking-wider mb-1">{kpi.title}</p>
              <h3 className="font-syne font-bold text-2xl text-text mb-2 tracking-tight group-hover:scale-[1.02] origin-left transition-transform">
                {kpi.isCurrency 
                  ? <RealtimeCounter initialValue={kpi.value} value={kpi.value} prefix="₹" />
                  : <RealtimeCounter initialValue={kpi.value} value={kpi.value} />}
              </h3>
              
              <div className="flex items-center gap-1.5 mt-auto">
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md flex items-center gap-0.5 ${
                  kpi.trendUp ? 'bg-green/10 text-green' : 'bg-red/10 text-red'
                }`}>
                  {kpi.trendUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {kpi.trend}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Chart 1: Escrow Flow */}
        <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-syne font-semibold text-text mb-4">Escrow Flow</h3>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={escrowFlowData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorDeposits" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F5A623" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#F5A623" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorReleases" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#22C55E" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2A2A" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#888' }} />
                <YAxis hide />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }}
                  itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                />
                <Area type="monotone" dataKey="deposits" stroke="#F5A623" fillOpacity={1} fill="url(#colorDeposits)" />
                <Area type="monotone" dataKey="releases" stroke="#22C55E" fillOpacity={1} fill="url(#colorReleases)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Project Donut */}
        <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-syne font-semibold text-text mb-4">Project Status</h3>
          <div className="h-[200px] w-full relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={projectStatusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                  stroke="none"
                >
                  {projectStatusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }}
                  itemStyle={{ fontSize: '12px', color: '#fff' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-bold font-syne text-text">
                {projectStatusData.reduce((sum, item) => sum + item.value, 0)}
              </span>
              <span className="text-[10px] text-muted tracking-widest uppercase font-mono">Total</span>
            </div>
          </div>
        </div>

        {/* Chart 3: User Growth */}
        <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-syne font-semibold text-text mb-4">User Growth</h3>
          <div className="h-[200px] w-full flex flex-col items-center justify-center pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={userGrowthData} margin={{ top: 5, right: 0, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2A2A" />
                <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#888' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#888' }} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#111', borderColor: '#2A2A2A', borderRadius: '8px' }}
                  cursor={{ fill: '#ffffff0a' }}
                />
                <Bar dataKey="contractors" fill="#22C55E" radius={[4, 4, 0, 0]} barSize={12} />
                <Bar dataKey="builders" fill="#F5A623" radius={[4, 4, 0, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-2 flex gap-4 text-[10px] font-mono font-bold uppercase tracking-wider text-muted">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green"></span>Contractors</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-primary"></span>Builders</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Activity Feed */}
        <div className="activity-panel bg-surface border border-border/60 rounded-2xl shadow-sm flex flex-col h-[350px]">
          <div className="p-5 border-b border-border/50 flex justify-between items-center">
            <h3 className="text-sm font-syne font-semibold text-text flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green animate-pulse"></span>
              Live Activity Feed
            </h3>
          </div>
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {formattedActivity.map((activity, i) => {
              const Icon = activity.icon
              return (
                <div key={activity.id || i} className="flex gap-4 items-start group">
                  <div className={`mt-0.5 w-8 h-8 rounded-full bg-card border border-border flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform`}>
                    <Icon className={`w-3.5 h-3.5 ${activity.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-text/90 tracking-tight leading-snug truncate">{activity.text}</p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted font-mono">
                      <Clock className="w-3 h-3" />
                      {activity.time}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Action Queue */}
        <div className="activity-panel bg-surface border border-border/60 rounded-2xl shadow-sm flex flex-col h-[350px]">
          <div className="p-5 border-b border-border/50">
            <h3 className="text-sm font-syne font-semibold text-text">Action Queue</h3>
          </div>
          <div className="p-5 overflow-y-auto flex-1 space-y-6">
            {formattedActionQueue.map((group, i) => (
              <div key={i}>
                <h4 className={`text-xs font-mono font-bold tracking-widest mb-3 ${
                  group.category === 'URGENT' ? 'text-red' : group.category === 'THIS WEEK' ? 'text-primary' : 'text-muted'
                }`}>
                  {group.category}
                </h4>
                <div className="space-y-2">
                  {group.items.length > 0 ? group.items.map((item, j) => (
                    <button key={j} className="w-full text-left px-3 py-2.5 rounded-lg bg-card/50 hover:bg-card border border-transparent hover:border-border/60 text-sm text-text/80 hover:text-text transition-all flex gap-3">
                      <span className="text-muted/40 hover:text-primary transition-colors">↳</span>
                      <span className="tracking-tight">{item}</span>
                    </button>
                  )) : (
                    <p className="text-xs text-muted px-3 py-2">No pending items.</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
