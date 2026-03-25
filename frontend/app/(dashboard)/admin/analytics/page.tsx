'use client'

import { useRef, useState, useEffect, useMemo } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { TrendingUp, Users, AlertTriangle, Shield, Download } from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Legend, LineChart, Line
} from 'recharts'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AdminGuard } from '@/components/ui/AdminGuard'

type AnalyticsRow = Record<string, string | number>

interface AnalyticsData {
   revenue_trends: AnalyticsRow[]
   user_growth: AnalyticsRow[]
   dispute_metrics: AnalyticsRow[]
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function AdminAnalyticsPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()

  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<AnalyticsData>({
     revenue_trends: [],
     user_growth: [],
     dispute_metrics: []
  })

   const metrics = useMemo(() => {
      const latestRevenue = data.revenue_trends.at(-1) || {}
      const latestGrowth = data.user_growth.at(-1) || {}
      const latestDisputes = data.dispute_metrics.at(-1) || {}

      const asNumber = (value: string | number | undefined) => {
         const num = Number(value)
         return Number.isFinite(num) ? num : 0
      }

      return {
         escrow: asNumber(latestRevenue.escrow as string | number | undefined),
         revenue: asNumber(latestRevenue.revenue as string | number | undefined),
         contractors: asNumber(latestGrowth.contractors as string | number | undefined),
         builders: asNumber(latestGrowth.builders as string | number | undefined),
         resolved: asNumber(latestDisputes.resolved as string | number | undefined),
         escalated: asNumber(latestDisputes.escalated as string | number | undefined),
      }
   }, [data])

   const hasAnyData =
      data.revenue_trends.length > 0 ||
      data.user_growth.length > 0 ||
      data.dispute_metrics.length > 0

  useEffect(() => {
    const fetchAnalytics = async () => {
      if (!user?.id) return
      setLoading(true)
      try {
            if (USE_DUMMY_DATA) {
               setData({
                  revenue_trends: [
                     { name: 'Nov', escrow: 4200000, revenue: 125000 },
                     { name: 'Dec', escrow: 5100000, revenue: 168000 },
                     { name: 'Jan', escrow: 4700000, revenue: 151000 },
                     { name: 'Feb', escrow: 6200000, revenue: 196000 },
                     { name: 'Mar', escrow: 6900000, revenue: 224000 },
                     { name: 'Apr', escrow: 7300000, revenue: 248000 },
                  ],
                  user_growth: [
                     { name: 'Nov', builders: 18, contractors: 44 },
                     { name: 'Dec', builders: 25, contractors: 52 },
                     { name: 'Jan', builders: 22, contractors: 48 },
                     { name: 'Feb', builders: 29, contractors: 61 },
                     { name: 'Mar', builders: 33, contractors: 66 },
                     { name: 'Apr', builders: 36, contractors: 72 },
                  ],
                  dispute_metrics: [
                     { name: 'Nov', resolved: 8, escalated: 2 },
                     { name: 'Dec', resolved: 11, escalated: 3 },
                     { name: 'Jan', resolved: 9, escalated: 2 },
                     { name: 'Feb', resolved: 14, escalated: 1 },
                     { name: 'Mar', resolved: 16, escalated: 2 },
                     { name: 'Apr', resolved: 18, escalated: 1 },
                  ],
               })
               return
            }

        const res = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/analytics`, {
          headers: { Authorization: `Bearer ${user.id}` }
        })
        setData(res.data)
         } catch {
        toast.error('Failed to load analytics data')
      } finally {
        setLoading(false)
      }
    }
    fetchAnalytics()
  }, [user?.id])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.chart-panel', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.1, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, data] })

   const handleExportCsv = () => {
      const sections = [
         ...(data.revenue_trends || []).map((row) => ({ section: 'revenue_trends', ...row })),
         ...(data.user_growth || []).map((row) => ({ section: 'user_growth', ...row })),
         ...(data.dispute_metrics || []).map((row) => ({ section: 'dispute_metrics', ...row })),
      ]

      if (sections.length === 0) {
         toast.error('No analytics data to export')
         return
      }

      const keys = Array.from(new Set(sections.flatMap((row) => Object.keys(row))))
      const escapeCsv = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
      const csv = [
         keys.join(','),
         ...sections.map((row) => keys.map((key) => escapeCsv(row[key as keyof typeof row])).join(',')),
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
         <div ref={containerRef} className="w-full min-h-[calc(100vh-9rem)] space-y-8 pb-8">
        
        {/* Header */}
      <div className="border-b border-border/50 pb-6 flex flex-col md:flex-row md:justify-between md:items-end gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-blue-500" />
              </div>
              <span className="text-xs font-mono font-semibold text-blue-500 uppercase tracking-widest">Platform Telemetry</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">Analytics Dashboard</h1>
            <p className="text-muted text-sm mt-1">Macro-level insights into platform liquidity, user adoption, and dispute rates.</p>
          </div>

               <button
                  onClick={handleExportCsv}
                  disabled={loading}
                  className="flex items-center gap-2 px-4 py-2 border border-border/50 text-text rounded-xl font-bold bg-surface hover:bg-card transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
               >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

            {loading ? (
           <div className="flex justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin"/></div>
            ) : !hasAnyData ? (
               <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-10 min-h-[360px] flex flex-col items-center justify-center text-center">
                  <h2 className="font-syne font-bold text-2xl text-text mb-2">No analytics data yet</h2>
                  <p className="text-muted max-w-xl">Once users and transactions are active, this dashboard will automatically populate with revenue trends, growth metrics, and dispute telemetry.</p>
               </div>
        ) : (
          <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                     <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
                        <p className="text-xs uppercase tracking-wider text-muted mb-2">Escrow (latest)</p>
                        <p className="font-mono text-2xl font-bold text-text">₹{metrics.escrow.toLocaleString('en-IN')}</p>
                     </div>
                     <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
                        <p className="text-xs uppercase tracking-wider text-muted mb-2">Platform Revenue</p>
                        <p className="font-mono text-2xl font-bold text-green">₹{metrics.revenue.toLocaleString('en-IN')}</p>
                     </div>
                     <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
                        <p className="text-xs uppercase tracking-wider text-muted mb-2">New Users (latest)</p>
                        <p className="font-mono text-2xl font-bold text-text">{(metrics.builders + metrics.contractors).toLocaleString('en-IN')}</p>
                     </div>
                     <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-5">
                        <p className="text-xs uppercase tracking-wider text-muted mb-2">Dispute Resolution</p>
                        <p className="font-mono text-2xl font-bold text-text">{metrics.resolved} <span className="text-sm text-muted font-medium">resolved / {metrics.escalated} escalated</span></p>
                     </div>
                  </div>

             {/* Main Chart - Revenue & Escrow */}
             <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-6">
                <div className="mb-6">
                   <h2 className="font-syne font-bold text-xl text-text flex items-center gap-2">
                       <Shield className="w-5 h-5 text-primary" />
                       Escrow vs Platform Revenue (6 Months)
                   </h2>
                </div>
                
                <div className="h-[420px] w-full">
                   <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.revenue_trends}>
                         <defs>
                           <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                             <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3}/>
                             <stop offset="95%" stopColor="#22C55E" stopOpacity={0}/>
                           </linearGradient>
                           <linearGradient id="colorEscrow" x1="0" y1="0" x2="0" y2="1">
                             <stop offset="5%" stopColor="#F5A623" stopOpacity={0.3}/>
                             <stop offset="95%" stopColor="#F5A623" stopOpacity={0}/>
                           </linearGradient>
                         </defs>
                         <CartesianGrid strokeDasharray="3 3" stroke="#2A2A2A" vertical={false} />
                         <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                         <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `₹${(val/1000).toFixed(0)}k`} />
                         <Tooltip 
                            contentStyle={{ backgroundColor: '#1A1A1A', borderColor: '#2A2A2A', borderRadius: '12px', fontWeight: 'bold' }}
                            itemStyle={{ color: '#F0F0F0' }}
                         />
                         <Legend />
                         <Area type="monotone" dataKey="escrow" name="Total Escrow Value (₹)" stroke="#F5A623" fillOpacity={1} fill="url(#colorEscrow)" strokeWidth={3} />
                         <Area type="monotone" dataKey="revenue" name="Net Platform Fee (₹)" stroke="#22C55E" fillOpacity={1} fill="url(#colorRevenue)" strokeWidth={3} />
                      </AreaChart>
                   </ResponsiveContainer>
                </div>
             </div>

             <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* User Growth Chart */}
                <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-6">
                   <div className="mb-6">
                      <h2 className="font-syne font-bold text-lg text-text flex items-center gap-2">
                          <Users className="w-4 h-4 text-blue-500" />
                          User Adoption Rate
                      </h2>
                   </div>
                   
                   <div className="h-[320px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                         <BarChart data={data.user_growth}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#2A2A2A" vertical={false} />
                            <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                            <Tooltip 
                               cursor={{fill: '#2A2A2A'}}
                               contentStyle={{ backgroundColor: '#1A1A1A', borderColor: '#2A2A2A', borderRadius: '12px' }}
                            />
                            <Legend />
                            <Bar dataKey="contractors" name="New Contractors" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="builders" name="New Builders" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                         </BarChart>
                      </ResponsiveContainer>
                   </div>
                </div>

                {/* Dispute Metrics Chart */}
                <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-6">
                   <div className="mb-6">
                      <h2 className="font-syne font-bold text-lg text-text flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-red" />
                          Dispute Resolution Velocity
                      </h2>
                   </div>
                   
                   <div className="h-[320px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                         <LineChart data={data.dispute_metrics}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#2A2A2A" vertical={false} />
                            <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                            <Tooltip 
                               contentStyle={{ backgroundColor: '#1A1A1A', borderColor: '#2A2A2A', borderRadius: '12px' }}
                            />
                            <Legend />
                            <Line type="monotone" dataKey="resolved" name="Resolved Disputes" stroke="#22C55E" strokeWidth={3} dot={{r: 4}} activeDot={{r: 6}} />
                            <Line type="monotone" dataKey="escalated" name="Escalated to Legal" stroke="#EF4444" strokeWidth={3} dot={{r: 4}} activeDot={{r: 6}} />
                         </LineChart>
                      </ResponsiveContainer>
                   </div>
                </div>

             </div>
          </div>
        )}
      </div>
    </AdminGuard>
  )
}
