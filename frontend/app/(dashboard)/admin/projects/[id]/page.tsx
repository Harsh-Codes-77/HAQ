'use client'

import { useRef, useState, useEffect, use, useCallback } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import Link from 'next/link'
import { 
  ArrowLeft, Ban, ShieldAlert,
  MapPin, Clock, Wallet, Info, ShieldCheck
} from 'lucide-react'
import axios from 'axios'
import HAQBadge from '@/components/ui/HAQBadge'
import { RiskBadge, RiskLevel } from '@/components/ui/RiskBadge'
import { AdminActionModal } from '@/components/ui/AdminActionModal'
import { RealtimeCounter } from '@/components/ui/RealtimeCounter'
import LongText from '@/components/ui/LongText'
import toast from 'react-hot-toast'

interface ProjectDetail {
  id: string
  title: string
  description: string
  address: string
  city: string
  state: string
  project_type: string
  total_amount: number
  escrow_amount: number
  status: string
  created_at: string
  completion_date: string | null
  builder: { id: string; full_name: string; email: string; phone?: string } | null
  contractor: { id: string; full_name: string; email: string; phone?: string } | null
}

interface ProjectEscrowTxn {
  id: string
  project_id: string
  project_title: string
  amount: number
  status: string
  type: string
  created_at: string
}

interface ProjectDispute {
  id: string
  description: string
  status: string
  created_at: string
}

interface ProjectAuditLog {
  id: string
  action: string
  resource_type: string
  resource_id: string
  admin_name: string
  created_at: string
}

export default function ProjectDeepProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const projectId = resolvedParams.id
  
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  
  const [project, setProject] = useState<ProjectDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'overview' | 'escrow' | 'audit'>('overview')

  const [modalOpen, setModalOpen] = useState(false)
  const [modalAction, setModalAction] = useState<'freeze' | 'force_release' | 'force_refund'>('freeze')
  const [actionLoading, setActionLoading] = useState(false)
  const [escrowRows, setEscrowRows] = useState<ProjectEscrowTxn[]>([])
  const [projectDisputes, setProjectDisputes] = useState<ProjectDispute[]>([])
  const [projectAuditLogs, setProjectAuditLogs] = useState<ProjectAuditLog[]>([])

  const tabs: Array<{ id: 'overview' | 'escrow' | 'audit'; label: string; icon: typeof Info }> = [
    { id: 'overview', label: 'Overview', icon: Info },
    { id: 'escrow', label: 'Escrow Tracker', icon: Wallet },
    { id: 'audit', label: 'Disputes & Audit', icon: ShieldAlert },
  ]

  const fetchProject = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const res = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/projects/${projectId}`, {
        headers: { Authorization: `Bearer ${user.id}` }
      })
      setProject(res.data.project)

      try {
        const [escrowRes, disputesRes, auditRes] = await Promise.all([
          axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/escrow`, {
            headers: { Authorization: `Bearer ${user.id}` },
            params: { project_id: projectId, status: 'all', limit: 50 },
          }),
          axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/disputes`, {
            headers: { Authorization: `Bearer ${user.id}` },
            params: { project_id: projectId, status: 'all', page: 1, limit: 20 },
          }),
          axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/audit`, {
            headers: { Authorization: `Bearer ${user.id}` },
            params: { resource_type: 'project', target_id: projectId, limit: 20 },
          }),
        ])

        setEscrowRows(escrowRes.data.transactions || [])
        setProjectDisputes(disputesRes.data.disputes || [])
        setProjectAuditLogs(auditRes.data.logs || [])
      } catch (detailErr) {
        console.error('Failed to load project scoped admin feeds:', detailErr)
        setEscrowRows([])
        setProjectDisputes([])
        setProjectAuditLogs([])
      }
    } catch {
      toast.error('Failed to load project details')
    } finally {
      setLoading(false)
    }
  }, [user?.id, projectId])

  useEffect(() => {
    fetchProject()
  }, [fetchProject])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.header-card', { y: -20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out' })
    gsap.fromTo('.tab-panel', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, activeTab] })

  const getRiskLevel = (proj: ProjectDetail): RiskLevel => {
    if (proj.status === 'disputed') return 'high'
    if (proj.status === 'open' && new Date(proj.created_at).getTime() < Date.now() - 30 * 24 * 60 * 60 * 1000) return 'medium'
    if (proj.total_amount > 5000000) return 'medium'
    return 'low'
  }

  const handleAction = async () => {
    if (!user?.id || !project) return

    setActionLoading(true)
    try {
      if (modalAction === 'freeze') {
        await axios.put(
          `${process.env.NEXT_PUBLIC_API_URL}/api/admin/projects/${project.id}/freeze`,
          {},
          { headers: { Authorization: `Bearer ${user.id}` } },
        )
        toast.success('Project frozen successfully')
      } else if (modalAction === 'force_release') {
        await axios.post(
          `${process.env.NEXT_PUBLIC_API_URL}/api/admin/projects/${project.id}/force-release`,
          {},
          { headers: { Authorization: `Bearer ${user.id}` } },
        )
        toast.success('Funds released to contractor')
      } else if (modalAction === 'force_refund') {
        await axios.post(
          `${process.env.NEXT_PUBLIC_API_URL}/api/admin/projects/${project.id}/force-refund`,
          {},
          { headers: { Authorization: `Bearer ${user.id}` } },
        )
        toast.success('Funds refunded to builder')
      }

      await fetchProject()
      
      setModalOpen(false)
    } catch {
      toast.error('Action failed')
    } finally {
      setActionLoading(false)
    }
  }

  const formatAmount = (val: number) => {
    if (!val) return '₹0'
    return `₹${val.toLocaleString('en-IN')}`
  }

  const escrowReleased = escrowRows
    .filter((row) => row.status === 'released')
    .reduce((sum, row) => sum + Number(row.amount || 0), 0)

  const escrowHeld = escrowRows
    .filter((row) => row.status === 'held')
    .reduce((sum, row) => sum + Number(row.amount || 0), 0)

  const readable = (value: string) => value.replace(/_/g, ' ')

  if (loading || !project) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  return (
    <div ref={containerRef} className="space-y-6 max-w-5xl mx-auto">
      <Link href="/admin/projects" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary transition-colors font-medium">
        <ArrowLeft className="w-4 h-4" /> Back to Projects
      </Link>

      {/* Header Profile Card */}
      <div className="header-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row gap-6 justify-between items-start md:items-center">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="font-syne font-bold text-2xl text-text leading-tight">{project.title}</h1>
            <HAQBadge status={project.status} />
            <RiskBadge level={getRiskLevel(project)} />
          </div>
          <div className="flex items-center gap-4 text-xs text-muted">
            <span className="font-mono">{project.id.slice(0, 13)}</span>
            <div className="w-1 h-1 rounded-full bg-border" />
            <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{project.city}, {project.state}</span>
            <div className="w-1 h-1 rounded-full bg-border" />
            <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{new Date(project.created_at).toLocaleDateString()}</span>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex gap-3">
          <button 
            onClick={() => { setModalAction('force_release'); setModalOpen(true); }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-green/10 border border-green/20 text-green hover:bg-green hover:text-bg transition-colors flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" /> Force Release
          </button>

          <button 
            onClick={() => { setModalAction('freeze'); setModalOpen(true); }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-red/10 border border-red/20 text-red hover:bg-red hover:text-white transition-colors flex items-center gap-2"
          >
            <Ban className="w-4 h-4" /> Freeze Project
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-border/50">
        {tabs.map(tab => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-all ${
                isActive ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text hover:bg-card/30'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Tab Content Areas */}
      <div className="tab-panel min-h-[400px]">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-surface border border-border/60 rounded-2xl p-6">
              <h3 className="font-syne font-bold text-lg mb-4 text-text">Project Details</h3>
              <LongText text={project.description} collapsedChars={320} className="text-sm text-text/80 leading-relaxed mb-6" />
              
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-card/50 rounded-xl p-4 border border-border/30">
                  <p className="text-xs text-muted uppercase tracking-wider mb-1">Total Value</p>
                  <p className="font-bold text-xl text-primary font-mono">{formatAmount(project.total_amount)}</p>
                </div>
                <div className="bg-card/50 rounded-xl p-4 border border-border/30">
                  <p className="text-xs text-muted uppercase tracking-wider mb-1">Project Type</p>
                  <p className="font-bold text-lg capitalize">{project.project_type}</p>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-surface border border-border/60 rounded-2xl p-6">
                <h3 className="font-syne font-bold text-sm text-muted uppercase tracking-wider mb-4">Builder</h3>
                {project.builder ? (
                  <div>
                    <Link href={`/admin/users/${project.builder.id}`} className="font-bold text-text hover:text-primary transition-colors block mb-1">
                      {project.builder.full_name}
                    </Link>
                    <p className="text-sm text-muted">{project.builder.email}{project.builder.phone ? ` • ${project.builder.phone}` : ''}</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted">No builder assigned.</p>
                )}
              </div>

              <div className="bg-surface border border-border/60 rounded-2xl p-6">
                <h3 className="font-syne font-bold text-sm text-muted uppercase tracking-wider mb-4">Contractor</h3>
                {project.contractor ? (
                  <div>
                    <Link href={`/admin/users/${project.contractor.id}`} className="font-bold text-text hover:text-green transition-colors block mb-1">
                      {project.contractor.full_name}
                    </Link>
                    <p className="text-sm text-muted">{project.contractor.email}{project.contractor.phone ? ` • ${project.contractor.phone}` : ''}</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted italic">Awaiting contractor bids.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Escrow Tracker */}
        {activeTab === 'escrow' && (
          <div className="space-y-6">
            <div className="bg-surface border border-border/60 rounded-2xl p-6 flex flex-col items-center justify-center h-48 relative overflow-hidden">
               <div className="absolute inset-0 bg-primary/5 pointer-events-none" />
               <p className="text-sm text-muted uppercase tracking-widest font-mono font-bold mb-2 z-10">Total Funds Locked In Escrow</p>
               <h2 className="text-5xl font-syne font-bold text-primary z-10 tracking-tighter">
                 <RealtimeCounter initialValue={project.escrow_amount} value={project.escrow_amount} prefix="₹" />
               </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase font-mono text-muted">Held</p>
                <p className="text-2xl font-syne font-bold text-text mt-2">{formatAmount(escrowHeld)}</p>
              </div>
              <div className="bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase font-mono text-muted">Released</p>
                <p className="text-2xl font-syne font-bold text-green mt-2">{formatAmount(escrowReleased)}</p>
              </div>
              <div className="bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase font-mono text-muted">Transactions</p>
                <p className="text-2xl font-syne font-bold text-text mt-2">{escrowRows.length}</p>
              </div>
            </div>

            <div className="bg-surface border border-border/60 rounded-2xl p-6">
              <h3 className="font-syne font-bold text-lg text-text mb-4">Escrow Ledger</h3>
              {escrowRows.length === 0 ? (
                <p className="text-sm text-muted">No escrow transactions found for this project.</p>
              ) : (
                <div className="space-y-3">
                  {escrowRows.map((row) => (
                    <div key={row.id} className="rounded-xl border border-border/50 bg-card/40 p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-text">{readable(row.type)}</p>
                        <p className="text-xs text-muted mt-1">{new Date(row.created_at).toLocaleString('en-IN')}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-text">{formatAmount(Number(row.amount || 0))}</p>
                        <p className="text-[10px] uppercase tracking-wider text-muted mt-1">{readable(row.status)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Audit Tab */}
        {activeTab === 'audit' && (
          <div className="space-y-6">
            <div className="bg-surface border border-border/60 rounded-2xl p-6">
              <h3 className="font-syne font-bold text-lg text-text mb-4">Related Disputes</h3>
              {projectDisputes.length === 0 ? (
                <p className="text-sm text-muted">No disputes recorded for this project.</p>
              ) : (
                <div className="space-y-3">
                  {projectDisputes.map((dispute) => (
                    <Link key={dispute.id} href={`/admin/disputes/${dispute.id}`} className="block rounded-xl border border-border/50 bg-card/40 p-4 hover:border-primary/40 transition-colors">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-medium text-text line-clamp-2">{dispute.description}</p>
                          <p className="text-xs text-muted mt-1">{new Date(dispute.created_at).toLocaleString('en-IN')}</p>
                        </div>
                        <span className="text-[10px] uppercase font-semibold px-2 py-1 rounded border border-border/60 text-muted shrink-0">{readable(dispute.status)}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-surface border border-border/60 rounded-2xl p-6">
              <h3 className="font-syne font-bold text-lg text-text mb-4">Admin Audit Log</h3>
              {projectAuditLogs.length === 0 ? (
                <p className="text-sm text-muted">No admin audit entries found for this project id.</p>
              ) : (
                <div className="space-y-3">
                  {projectAuditLogs.map((log) => (
                    <div key={log.id} className="rounded-xl border border-border/50 bg-card/40 p-4 flex items-start justify-between gap-4">
                      <div>
                        <p className="font-medium text-text">{readable(log.action)}</p>
                        <p className="text-xs text-muted mt-1">{log.resource_type} • {log.resource_id}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs text-muted">{log.admin_name}</p>
                        <p className="text-xs text-muted mt-1">{new Date(log.created_at).toLocaleString('en-IN')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <AdminActionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={handleAction}
        loading={actionLoading}
        title={
          modalAction === 'freeze' ? 'Freeze Project' : 
          modalAction === 'force_release' ? 'Force Release Escrow' : 'Force Refund'
        }
        description={
          modalAction === 'freeze' 
            ? `Are you sure you want to freeze "${project.title}"? This restricts all escrow and chat functionality until un-frozen by an administrator.` 
            : modalAction === 'force_release' ? 'OVERRIDE: Release funds from escrow directly to the contractor without builder approval. This action triggers an audit log.' 
            : 'OVERRIDE: Refund escrow funds back to the builder without contractor approval.'
        }
        actionLabel={
          modalAction === 'freeze' ? 'Freeze Project' : 
          modalAction === 'force_release' ? 'Force Release' : 'Force Refund'
        }
        isDestructive={modalAction !== 'force_release'}
        requireConfirmationText={true}
        confirmationPhrase={`Confirm ${modalAction}`}
      />
    </div>
  )
}
