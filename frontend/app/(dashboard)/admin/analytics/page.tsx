'use client'

import { useRef, useState, useEffect } from 'react'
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

export default function AdminAnalyticsPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()

  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any>({
     revenue_trends: [],
     user_growth: [],
     dispute_metrics: []
  })

  useEffect(() => {
    const fetchAnalytics = async () => {
      if (!user?.id) return
      setLoading(true)
      try {
        const res = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/analytics`, {
          headers: { Authorization: `Bearer ${user.id}` }
        })
        setData(res.data)
      } catch (err) {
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

  return (
    <AdminGuard allowedRoles={['super_admin', 'finance']}>
      <div ref={containerRef} className="max-w-6xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="border-b border-border/50 pb-6 flex justify-between items-end">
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

          <button className="flex items-center gap-2 px-4 py-2 border border-border/50 text-text rounded-xl font-bold bg-surface hover:bg-card transition-colors text-sm">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

        {loading ? (
           <div className="flex justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin"/></div>
        ) : (
          <div className="space-y-6">
             {/* Main Chart - Revenue & Escrow */}
             <div className="chart-panel bg-surface border border-border/60 rounded-2xl p-6">
                <div className="mb-6">
                   <h2 className="font-syne font-bold text-xl text-text flex items-center gap-2">
                       <Shield className="w-5 h-5 text-primary" />
                       Escrow vs Platform Revenue (6 Months)
                   </h2>
                </div>
                
                <div className="h-[350px] w-full">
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
                   
                   <div className="h-[250px] w-full">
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
                   
                   <div className="h-[250px] w-full">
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
