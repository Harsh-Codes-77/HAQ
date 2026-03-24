'use client'

import { useRef, useState, useEffect } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { Users, FolderKanban, ShieldAlert, IndianRupee, Ban, Activity, TrendingUp, UserCheck } from 'lucide-react'
import axios from 'axios'

export default function AdminOverview() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  const router = useRouter()
  const [stats, setStats] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const role = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string)

  useEffect(() => {
    if (role && role !== 'admin') {
      router.replace('/builder')
    }
  }, [role, router])

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/stats`, {
          headers: { Authorization: `Bearer ${user?.id}` }
        })
        setStats(res.data)
      } catch (err) {
        console.error('Failed to fetch stats:', err)
        // Fallback to zeros
        setStats({
          totalBuilders: 0, totalContractors: 0, bannedUsers: 0,
          totalProjects: 0, activeProjects: 0, openDisputes: 0, totalEscrow: 0
        })
      } finally {
        setLoading(false)
      }
    }
    if (user?.id) fetchStats()
  }, [user?.id])

  useGSAP(() => {
    if (loading) return
    gsap.from('.stat-card', {
      y: 40, opacity: 0, duration: 0.6, stagger: 0.1,
      ease: 'back.out(1.4)', delay: 0.1
    })
    gsap.from('.activity-section', {
      y: 30, opacity: 0, duration: 0.6,
      ease: 'power3.out', delay: 0.5
    })
  }, { scope: containerRef, dependencies: [loading] })

  const formatCurrency = (val: number) => {
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(1)}Cr`
    if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`
    if (val >= 1000) return `₹${(val / 1000).toFixed(1)}K`
    return `₹${val}`
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  return (
    <div ref={containerRef} className="space-y-8">
      <div className="flex justify-between items-end mb-8 border-b border-border/50 pb-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-8 h-8 rounded-full bg-red/10 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4 text-red" />
            </div>
            <span className="text-xs font-mono font-semibold text-red uppercase tracking-widest">Admin Panel</span>
          </div>
          <h1 className="font-syne font-bold text-3xl text-text">Platform Overview</h1>
          <p className="text-muted text-sm mt-1">Monitor and manage the entire HAQ platform.</p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Total Builders</p>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-primary" />
            </div>
          </div>
          <h3 className="font-syne font-bold text-3xl text-text border-l-2 border-primary pl-3 leading-none">{stats?.totalBuilders || 0}</h3>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Total Contractors</p>
            <div className="w-10 h-10 rounded-full bg-green/10 flex items-center justify-center">
              <UserCheck className="w-5 h-5 text-green" />
            </div>
          </div>
          <h3 className="font-syne font-bold text-3xl text-text border-l-2 border-green pl-3 leading-none">{stats?.totalContractors || 0}</h3>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Active Projects</p>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <FolderKanban className="w-5 h-5 text-primary" />
            </div>
          </div>
          <h3 className="font-syne font-bold text-3xl text-text border-l-2 border-primary pl-3 leading-none">{stats?.activeProjects || 0}</h3>
          <p className="text-xs text-muted mt-2 pl-3">{stats?.totalProjects || 0} total projects</p>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Total Escrow</p>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <IndianRupee className="w-5 h-5 text-primary" />
            </div>
          </div>
          <h3 className="font-mono font-medium text-3xl text-text border-l-2 border-primary pl-3 leading-none">{formatCurrency(stats?.totalEscrow || 0)}</h3>
        </div>
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-5 shadow-sm hover:border-red/30 transition-colors">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-red/10 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-red" />
            </div>
            <div>
              <p className="text-muted text-xs font-medium uppercase tracking-wider">Open Disputes</p>
              <h3 className="font-syne font-bold text-2xl text-text">{stats?.openDisputes || 0}</h3>
            </div>
          </div>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-5 shadow-sm hover:border-red/30 transition-colors">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-red/10 flex items-center justify-center">
              <Ban className="w-6 h-6 text-red" />
            </div>
            <div>
              <p className="text-muted text-xs font-medium uppercase tracking-wider">Banned Users</p>
              <h3 className="font-syne font-bold text-2xl text-text">{stats?.bannedUsers || 0}</h3>
            </div>
          </div>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-5 shadow-sm hover:border-green/30 transition-colors">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-green/10 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-green" />
            </div>
            <div>
              <p className="text-muted text-xs font-medium uppercase tracking-wider">Total Users</p>
              <h3 className="font-syne font-bold text-2xl text-text">{(stats?.totalBuilders || 0) + (stats?.totalContractors || 0)}</h3>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="activity-section bg-surface border border-border/60 rounded-2xl p-6 shadow-sm">
        <h3 className="font-syne font-semibold text-xl text-text mb-6">Quick Actions</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={() => router.push('/admin/users')}
            className="flex items-center gap-3 p-4 rounded-xl bg-card border border-border/50 hover:border-primary/30 transition-colors text-left group"
          >
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
              <Users className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-text">Manage Users</p>
              <p className="text-xs text-muted">Ban, unban, view all users</p>
            </div>
          </button>

          <button
            onClick={() => router.push('/admin/projects')}
            className="flex items-center gap-3 p-4 rounded-xl bg-card border border-border/50 hover:border-primary/30 transition-colors text-left group"
          >
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
              <FolderKanban className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-text">Manage Projects</p>
              <p className="text-xs text-muted">View, delete builder posts</p>
            </div>
          </button>

          <button
            onClick={() => router.push('/admin/disputes')}
            className="flex items-center gap-3 p-4 rounded-xl bg-card border border-border/50 hover:border-red/30 transition-colors text-left group"
          >
            <div className="w-10 h-10 rounded-full bg-red/10 flex items-center justify-center group-hover:bg-red/20 transition-colors">
              <ShieldAlert className="w-5 h-5 text-red" />
            </div>
            <div>
              <p className="text-sm font-semibold text-text">Resolve Disputes</p>
              <p className="text-xs text-muted">{stats?.openDisputes || 0} open disputes</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}
