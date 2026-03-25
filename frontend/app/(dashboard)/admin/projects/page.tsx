'use client'

import { useRef, useState, useEffect, useCallback } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { Search, Trash2, Shield, Eye } from 'lucide-react'
import axios from 'axios'
import ConfirmModal from '@/components/ui/ConfirmModal'
import HAQBadge from '@/components/ui/HAQBadge'
import Link from 'next/link'
import { RiskBadge, RiskLevel } from '@/components/ui/RiskBadge'
import toast from 'react-hot-toast'

interface Project {
  id: string
  title: string
  description: string
  city: string
  project_type: string
  total_amount: number
  escrow_amount: number
  status: string
  created_at: string
  builder: { id: string; full_name: string; email: string } | null
  contractor: { id: string; full_name: string; email: string } | null
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function AdminProjectsPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  const router = useRouter()

  const [projects, setProjects] = useState<Project[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const limit = 15

  // Delete modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  const role = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string)

  useEffect(() => {
    if (role && role !== 'admin') router.replace('/builder')
  }, [role, router])

  const fetchProjects = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      if (USE_DUMMY_DATA) {
        const dummyProjects: Project[] = [
          {
            id: 'proj_101', title: 'Luxury Villa Construction', description: 'Premium villa with basement parking', city: 'Gurugram',
            project_type: 'residential', total_amount: 12000000, escrow_amount: 4500000, status: 'in_progress',
            created_at: new Date(Date.now() - 35 * 86400000).toISOString(),
            builder: { id: 'usr_001', full_name: 'Rahul Sharma', email: 'rahul.builder@haq.in' },
            contractor: { id: 'usr_002', full_name: 'BuildIt Contractors', email: 'ops@buildit.in' },
          },
          {
            id: 'proj_102', title: 'Tech Park Fit-out', description: 'Corporate interiors and MEP', city: 'Pune',
            project_type: 'commercial', total_amount: 8600000, escrow_amount: 2100000, status: 'funded',
            created_at: new Date(Date.now() - 18 * 86400000).toISOString(),
            builder: { id: 'usr_004', full_name: 'Urban Spaces LLP', email: 'admin@urbanspaces.in' },
            contractor: null,
          },
        ]
        setProjects(dummyProjects)
        setTotal(dummyProjects.length)
        return
      }

      const res = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/projects`, {
        headers: { Authorization: `Bearer ${user.id}` },
        params: { status: statusFilter, search, page, limit }
      })
      setProjects(res.data.projects || [])
      setTotal(res.data.total || 0)
    } catch (err) {
      console.error('Failed to fetch projects:', err)
      toast.error('Failed to load projects')
    } finally {
      setLoading(false)
    }
  }, [user?.id, statusFilter, search, page])

  useEffect(() => { fetchProjects() }, [fetchProjects])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.project-row', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out'
    })
  }, { scope: containerRef, dependencies: [loading, projects] })

  const handleDelete = async () => {
    if (!selectedProject) return
    setActionLoading(true)
    try {
      if (!USE_DUMMY_DATA) {
        await axios.delete(
          `${process.env.NEXT_PUBLIC_API_URL}/api/admin/projects/${selectedProject.id}`,
          { headers: { Authorization: `Bearer ${user?.id}` } }
        )
      }
      toast.success('Project deleted successfully')
      setDeleteModalOpen(false)
      fetchProjects()
    } catch (err) {
      toast.error('Failed to delete project')
    } finally {
      setActionLoading(false)
    }
  }

  const formatAmount = (val: number) => {
    if (!val) return '₹0'
    return `₹${val.toLocaleString('en-IN')}`
  }

  const getRiskLevel = (proj: Project): RiskLevel => {
    if (proj.status === 'disputed') return 'high'
    if (proj.status === 'open' && new Date(proj.created_at).getTime() < Date.now() - 30 * 24 * 60 * 60 * 1000) return 'medium'
    if (proj.total_amount > 5000000) return 'medium'
    return 'low'
  }

  const totalPages = Math.ceil(total / limit)

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header */}
      <div className="border-b border-border/50 pb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-8 h-8 rounded-full bg-red/10 flex items-center justify-center">
              <Shield className="w-4 h-4 text-red" />
            </div>
            <span className="text-xs font-mono font-semibold text-red uppercase tracking-widest">Admin Panel</span>
          </div>
          <h1 className="font-syne font-bold text-3xl text-text">Manage Projects</h1>
          <p className="text-muted text-sm mt-1">View all builder projects. Monitor risks and manage escrow disputes.</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            type="text"
            placeholder="Search by project title..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm placeholder:text-muted/60 focus:outline-none focus:border-primary/50 transition-colors"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
          className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="funded">Funded</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="disputed">Disputed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <p className="text-xs text-muted font-mono">{total} projects found</p>

      {/* Projects Table */}
      <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          </div>
        ) : projects.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-muted text-sm">No projects found matching your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                  <th className="px-6 py-4 font-medium border-b border-border/50">Project</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Builder</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Contractor</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Amount</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Risk</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {projects.map((proj) => (
                  <tr key={proj.id} className="project-row hover:bg-card/50 transition-colors group">
                    <td className="px-6 py-4">
                      <Link href={`/admin/projects/${proj.id}`}>
                        <p className="font-syne font-semibold text-text group-hover:text-primary transition-colors cursor-pointer">{proj.title}</p>
                      </Link>
                      <p className="text-xs text-muted mt-1 capitalize">{proj.project_type} • {proj.city}</p>
                    </td>
                    <td className="px-6 py-4 text-sm text-text/80">{proj.builder?.full_name || '—'}</td>
                    <td className="px-6 py-4 text-sm text-text/80">{proj.contractor?.full_name || 'Not Assigned'}</td>
                    <td className="px-6 py-4">
                      <p className="font-mono text-sm text-text/90 font-medium">{formatAmount(proj.total_amount)}</p>
                      {proj.escrow_amount > 0 && (
                        <p className="text-xs text-muted font-mono mt-1">Escrow: {formatAmount(proj.escrow_amount)}</p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <RiskBadge level={getRiskLevel(proj)} />
                    </td>
                    <td className="px-6 py-4">
                      <HAQBadge status={proj.status} />
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => { setSelectedProject(proj); setDeleteModalOpen(true) }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-red hover:text-white hover:bg-red px-3 py-1.5 rounded-lg border border-red/30 transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center gap-2 pt-2">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-9 h-9 rounded-lg text-xs font-bold transition-colors ${
                page === p
                  ? 'bg-primary text-bg'
                  : 'bg-card text-muted border border-border/50 hover:text-text'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* Delete Modal */}
      <ConfirmModal
        isOpen={deleteModalOpen}
        onConfirm={handleDelete}
        onCancel={() => setDeleteModalOpen(false)}
        title="Delete Project"
        message={`Are you sure you want to permanently delete "${selectedProject?.title}"? This will also remove all associated milestones, disputes, transactions, and reviews. This action cannot be undone.`}
        confirmText="Delete Project"
        variant="danger"
        loading={actionLoading}
      />
    </div>
  )
}
