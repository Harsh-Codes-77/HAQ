'use client'

import { abbreviateAmount } from '@/lib/format'
import { useRef, useState, useEffect, use } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { resolveApiBase } from '@/lib/api'
import { useUser } from '@clerk/nextjs'
import Link from 'next/link'
import { 
  ArrowLeft, Ban, ShieldAlert, Key, UserCheck, 
  MapPin, Phone, Mail, FileCheck, ClipboardList, Wallet, FolderKanban, Shield
} from 'lucide-react'
import axios from 'axios'
import { AdminActionModal } from '@/components/ui/AdminActionModal'
import toast from 'react-hot-toast'

interface UserProfile {
  id: string
  clerk_id: string
  full_name: string
  email: string
  role: string
  phone: string
  city: string
  state: string
  address: string
  rating: number
  total_reviews: number
  is_active: boolean
  created_at: string
  kyc_status: 'pending' | 'approved' | 'rejected' | 'none'
  kyc_data?: Record<string, unknown> | null
  metrics: {
    total_projects: number
    active_projects: number
    total_escrow_volume: number
    open_disputes: number
  }
}

interface UserProject {
  id: string
  title: string
  status: string
  total_amount: number
  escrow_amount: number
  created_at: string
}

interface UserEscrowTxn {
  id: string
  project_id: string
  project_title: string
  amount: number
  status: string
  type: string
  created_at: string
}

interface UserDispute {
  id: string
  description: string
  status: string
  created_at: string
  project: { id: string; title: string } | null
}

interface UserAuditLog {
  id: string
  action: string
  resource_type: string
  resource_id: string
  admin_name: string
  created_at: string
}

interface KycDocumentRecord {
  id?: string
  document_type?: string
  file_url?: string
  status?: string
}

interface KycSnapshot {
  source?: string
  documents?: KycDocumentRecord[]
}

interface UserTransactionLite {
  id: string
  project_id: string
  type: string
  amount: number
  net_amount: number | null
  status: string
  created_at: string
}

interface UserActivityLogRow {
  id: string
  action_type?: string
  action?: string
  target_type?: string
  target_id?: string
  created_at: string
}

interface AdminUserDetailResponse {
  user: Partial<UserProfile> & { aadhaar_verified?: boolean }
  quick_stats: Record<string, number>
  projects: UserProject[]
  transactions: UserTransactionLite[]
  kyc_documents: KycDocumentRecord[]
  activity_log: UserActivityLogRow[]
}

const API_BASE = resolveApiBase()

export default function UserDeepProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const userId = resolvedParams.id
  
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')

  const [modalOpen, setModalOpen] = useState(false)
  const [modalAction, setModalAction] = useState<'ban' | 'unban' | 'suspend' | 'reset_password'>('ban')
  const [actionLoading, setActionLoading] = useState(false)
  const [relatedLoading, setRelatedLoading] = useState(false)

  const [relatedProjects, setRelatedProjects] = useState<UserProject[]>([])
  const [relatedEscrow, setRelatedEscrow] = useState<UserEscrowTxn[]>([])
  const [relatedDisputes, setRelatedDisputes] = useState<UserDispute[]>([])
  const [relatedAudit, setRelatedAudit] = useState<UserAuditLog[]>([])

  const tabs = [
    { id: 'overview', label: 'Overview', icon: MapPin },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'escrow', label: 'Escrow History', icon: Wallet },
    { id: 'disputes', label: 'Disputes', icon: ShieldAlert },
    { id: 'kyc', label: 'KYC Documents', icon: FileCheck },
    { id: 'audit', label: 'Audit Trail', icon: ClipboardList },
  ]

  useEffect(() => {
    const fetchProfile = async () => {
      if (!user?.id) return
      try {
        const res = await axios.get<AdminUserDetailResponse>(`${API_BASE}/admin/users/${userId}`, {
          headers: { Authorization: `Bearer ${user.id}` }
        })

        const payload = res.data || {}
        const userRow = payload.user || {}
        const quick = payload.quick_stats || {}
        const projects = payload.projects || []
        const transactions = payload.transactions || []
        const kycDocuments = payload.kyc_documents || []
        const activityLog = payload.activity_log || []
        const projectLookup = new Map(projects.map((p) => [String(p.id), String(p.title || p.id)]))

        const kycStatus: UserProfile['kyc_status'] = userRow.aadhaar_verified
          ? 'approved'
          : kycDocuments.some((doc) => doc.status === 'pending')
            ? 'pending'
            : kycDocuments.some((doc) => doc.status === 'rejected')
              ? 'rejected'
              : 'none'

        const normalizedProfile: UserProfile = {
          id: String(userRow.id || userId),
          clerk_id: String(userRow.clerk_id || ''),
          full_name: String(userRow.full_name || 'Unknown User'),
          email: String(userRow.email || ''),
          role: String(userRow.role || 'builder'),
          phone: String(userRow.phone || ''),
          city: String(userRow.city || ''),
          state: String(userRow.state || ''),
          address: String(userRow.address || ''),
          rating: Number(userRow.rating || 0),
          total_reviews: Number(userRow.total_reviews || 0),
          is_active: Boolean(userRow.is_active ?? true),
          created_at: String(userRow.created_at || new Date(0).toISOString()),
          kyc_status: kycStatus,
          kyc_data: { source: 'admin_users_detail', documents: kycDocuments },
          metrics: {
            total_projects: Number(quick.total_projects || quick.active_projects || projects.length || 0),
            active_projects: Number(
              quick.active_projects
              || projects.filter((p) => ['funded', 'in_progress', 'open'].includes(String(p.status || ''))).length
              || 0,
            ),
            total_escrow_volume: Number(quick.active_escrow || quick.total_earned || 0),
            open_disputes: 0,
          },
        }

        setProfile(normalizedProfile)

        setRelatedProjects(projects)
        setRelatedEscrow(
          transactions.map((txn) => ({
            id: txn.id,
            project_id: txn.project_id,
            project_title: projectLookup.get(String(txn.project_id || '')) || String(txn.project_id || 'Unknown Project'),
            amount: Number(txn.net_amount || txn.amount || 0),
            status: txn.status,
            type: txn.type,
            created_at: txn.created_at,
          })),
        )
        setRelatedAudit(
          activityLog.map((log) => ({
            id: log.id,
            action: log.action_type || log.action || 'admin_action',
            resource_type: log.target_type || 'user',
            resource_id: log.target_id || userId,
            admin_name: 'Admin',
            created_at: log.created_at,
          })),
        )
      } catch {
        toast.error('Failed to load user profile')
      } finally {
        setLoading(false)
      }
    }
    fetchProfile()
  }, [user?.id, userId])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.profile-header', { y: -20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out' })
    gsap.fromTo('.tab-content', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, activeTab] })

  useEffect(() => {
    const fetchRelatedData = async () => {
      if (!user?.id || !profile?.id) return

      setRelatedLoading(true)
      try {
        const disputesRes = await axios.get(`${API_BASE}/admin/disputes`, {
          headers: { Authorization: `Bearer ${user.id}` },
          params: { user_id: profile.id, status: 'all', page: 1, limit: 20 },
        })

        setRelatedDisputes(disputesRes.data.disputes || [])
      } catch (err) {
        console.error('Failed to load user related admin data:', err)
        setRelatedDisputes([])
      } finally {
        setRelatedLoading(false)
      }
    }

    fetchRelatedData()
  }, [user?.id, profile?.id, profile?.role])

  const handleAction = async () => {
    if (!user?.id || !profile) return

    if (modalAction === 'reset_password') {
      toast.error('Password reset from admin panel is not implemented yet')
      setModalOpen(false)
      return
    }

    setActionLoading(true)
    try {
      const endpoint = modalAction === 'ban' ? 'ban' : 'unban'
      await axios.put(
        `${API_BASE}/admin/users/${profile.id}/${endpoint}`,
        {},
        { headers: { Authorization: `Bearer ${user.id}` } },
      )

      setProfile({ ...profile, is_active: modalAction === 'unban' })
      toast.success(modalAction === 'ban' ? 'User banned successfully' : 'User restored successfully')
      setModalOpen(false)
    } catch {
      toast.error('Action failed')
    } finally {
      setActionLoading(false)
    }
  }

  if (loading || !profile) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  const escrowTrackedTotal = relatedEscrow.reduce((sum, txn) => sum + Number(txn.amount || 0), 0)
  const escrowReleasedTotal = relatedEscrow
    .filter((txn) => txn.status === 'released')
    .reduce((sum, txn) => sum + Number(txn.amount || 0), 0)
  const kycDataSnapshot = (profile.kyc_data ?? null) as KycSnapshot | null
  const kycDocuments = Array.isArray(kycDataSnapshot?.documents) ? kycDataSnapshot.documents : []
  const statusPill = (status: string) => status.replace(/_/g, ' ')

  return (
    <div ref={containerRef} className="space-y-6 max-w-5xl mx-auto">
      <Link href="/admin/users" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary transition-colors font-medium">
        <ArrowLeft className="w-4 h-4" /> Back to Users
      </Link>

      {/* Header Profile Card */}
      <div className="profile-header bg-surface border border-border/60 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row gap-6 justify-between items-start md:items-center">
        <div className="flex gap-5 items-center">
          <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center text-2xl font-bold text-primary shadow-inner">
            {profile.full_name.charAt(0)}
          </div>
          <div>
            <h1 className="font-syne font-bold text-2xl text-text leading-tight flex items-center gap-3">
              {profile.full_name}
              {!profile.is_active && (
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-red/20 text-red border border-red/20">Banned</span>
              )}
            </h1>
            <div className="flex items-center gap-4 mt-2">
              <span className={`text-xs font-semibold px-2 py-0.5 ${profile.role === 'builder' ? 'text-primary' : 'text-green'} uppercase tracking-wider`}>
                {profile.role}
              </span>
              <div className="w-1 h-1 rounded-full bg-border" />
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <Mail className="w-3.5 h-3.5" /> {profile.email}
              </div>
              <div className="w-1 h-1 rounded-full bg-border" />
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <Shield className="w-3.5 h-3.5" /> 
                KYC: <span className={
                  profile.kyc_status === 'approved' ? 'text-green' : 
                  profile.kyc_status === 'rejected' ? 'text-red' : 'text-orange-500'
                }>{profile.kyc_status.toUpperCase()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex gap-3">
          <button 
            onClick={() => { setModalAction('reset_password'); setModalOpen(true); }}
            className="px-4 py-2 rounded-xl text-sm font-medium bg-card border border-border/50 text-text hover:border-primary/50 transition-colors flex items-center gap-2"
          >
            <Key className="w-4 h-4" /> Reset Password
          </button>

          {profile.is_active ? (
            <button 
              onClick={() => { setModalAction('ban'); setModalOpen(true); }}
              className="px-4 py-2 rounded-xl text-sm font-bold bg-red/10 border border-red/20 text-red hover:bg-red hover:text-white transition-colors flex items-center gap-2"
            >
              <Ban className="w-4 h-4" /> Ban User
            </button>
          ) : (
            <button 
              onClick={() => { setModalAction('unban'); setModalOpen(true); }}
              className="px-4 py-2 rounded-xl text-sm font-bold bg-green/10 border border-green/20 text-green hover:bg-green hover:text-bg transition-colors flex items-center gap-2"
            >
              <UserCheck className="w-4 h-4" /> Unban User
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide border-b border-border/50">
        {tabs.map(tab => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-all whitespace-nowrap ${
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
      <div className="tab-content min-h-[400px]">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-surface border border-border/60 rounded-2xl p-6">
              <h3 className="font-syne font-bold text-lg mb-4">Contact Details</h3>
              <div className="space-y-4 text-sm text-text/80 leading-relaxed">
                <div className="flex gap-4">
                  <Phone className="w-4 h-4 text-muted shrink-0 mt-0.5" />
                  <span>{profile.phone || 'Not verified'}</span>
                </div>
                <div className="flex gap-4">
                  <MapPin className="w-4 h-4 text-muted shrink-0 mt-0.5" />
                  <span>
                    {profile.address}<br/>
                    {profile.city}, {profile.state}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-surface border border-border/60 rounded-2xl p-6">
              <h3 className="font-syne font-bold text-lg mb-4">Platform Stats</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-card/50 rounded-xl p-4 border border-border/30">
                  <p className="text-xs text-muted uppercase tracking-wider mb-1">Projects</p>
                  <p className="font-bold text-xl">{profile.metrics.total_projects}</p>
                </div>
                <div className="bg-card/50 rounded-xl p-4 border border-border/30">
                  <p className="text-xs text-muted uppercase tracking-wider mb-1">Active</p>
                  <p className="font-bold text-xl text-green">{profile.metrics.active_projects}</p>
                </div>
                <div className="bg-card/50 rounded-xl p-4 border border-border/30">
                  <p className="text-xs text-muted uppercase tracking-wider mb-1">Escrow Vol</p>
                  <p className="font-bold text-xl">{abbreviateAmount(profile.metrics.total_escrow_volume)}</p>
                </div>
                <div className="bg-card/50 rounded-xl p-4 border border-border/30">
                  <p className="text-xs text-muted uppercase tracking-wider mb-1">Disputes</p>
                  <p className="font-bold text-xl text-red">{profile.metrics.open_disputes}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'projects' && (
          <div className="bg-surface border border-border/60 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-syne font-bold text-lg text-text">Linked Projects</h3>
              <span className="text-xs font-mono text-muted">{relatedProjects.length} records</span>
            </div>

            {relatedLoading ? (
              <div className="flex justify-center py-10"><div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
            ) : relatedProjects.length === 0 ? (
              <p className="text-sm text-muted">No projects found for this user.</p>
            ) : (
              <div className="space-y-3">
                {relatedProjects.map((project) => (
                  <Link key={project.id} href={`/admin/projects/${project.id}`} className="block rounded-xl border border-border/50 bg-card/40 p-4 hover:border-primary/40 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold text-text">{project.title}</p>
                        <p className="text-xs text-muted mt-1">{new Date(project.created_at).toLocaleDateString('en-IN')}</p>
                      </div>
                      <span className="text-[10px] uppercase font-semibold px-2 py-1 rounded border border-border/60 text-muted">{statusPill(project.status)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'escrow' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase font-mono text-muted">Tracked Volume</p>
                <p className="text-2xl font-syne font-bold text-text mt-2">{abbreviateAmount(escrowTrackedTotal)}</p>
              </div>
              <div className="bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase font-mono text-muted">Released</p>
                <p className="text-2xl font-syne font-bold text-green mt-2">{abbreviateAmount(escrowReleasedTotal)}</p>
              </div>
              <div className="bg-surface border border-border/60 rounded-2xl p-5">
                <p className="text-xs uppercase font-mono text-muted">Transactions</p>
                <p className="text-2xl font-syne font-bold text-text mt-2">{relatedEscrow.length}</p>
              </div>
            </div>

            <div className="bg-surface border border-border/60 rounded-2xl p-6">
              <h3 className="font-syne font-bold text-lg text-text mb-4">Recent Escrow Transactions</h3>
              {relatedLoading ? (
                <div className="flex justify-center py-10"><div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
              ) : relatedEscrow.length === 0 ? (
                <p className="text-sm text-muted">No escrow activity found for this user.</p>
              ) : (
                <div className="space-y-3">
                  {relatedEscrow.map((txn) => (
                    <div key={txn.id} className="rounded-xl border border-border/50 bg-card/40 p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-text">{txn.project_title}</p>
                        <p className="text-xs text-muted mt-1">{txn.type.replace(/_/g, ' ')} • {new Date(txn.created_at).toLocaleString('en-IN')}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-text">{abbreviateAmount(Number(txn.amount || 0))}</p>
                        <p className="text-[10px] uppercase tracking-wider text-muted mt-1">{statusPill(txn.status)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'disputes' && (
          <div className="bg-surface border border-border/60 rounded-2xl p-6">
            <h3 className="font-syne font-bold text-lg text-text mb-4">Dispute Records</h3>
            {relatedLoading ? (
              <div className="flex justify-center py-10"><div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
            ) : relatedDisputes.length === 0 ? (
              <p className="text-sm text-muted">No disputes found for this user.</p>
            ) : (
              <div className="space-y-3">
                {relatedDisputes.map((dispute) => (
                  <Link key={dispute.id} href={`/admin/disputes/${dispute.id}`} className="block rounded-xl border border-border/50 bg-card/40 p-4 hover:border-primary/40 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-medium text-text">{dispute.project?.title || 'Unlinked project dispute'}</p>
                        <p className="text-xs text-muted mt-1 line-clamp-2">{dispute.description}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[10px] uppercase font-semibold px-2 py-1 rounded border border-border/60 text-muted">{statusPill(dispute.status)}</p>
                        <p className="text-xs text-muted mt-2">{new Date(dispute.created_at).toLocaleDateString('en-IN')}</p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'kyc' && (
          <div className="bg-surface border border-border/60 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-syne font-bold text-lg text-text">KYC Snapshot</h3>
              <span className="text-xs uppercase font-semibold px-2 py-1 rounded border border-border/60 text-muted">{profile.kyc_status}</span>
            </div>

            {kycDocuments.length > 0 ? (
              <div className="space-y-3">
                {kycDocuments.map((doc) => (
                  <div key={doc.id || `${doc.document_type}-${doc.file_url}`} className="rounded-xl border border-border/50 bg-card/40 p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-medium text-text capitalize">{String(doc.document_type || 'document')}</p>
                      <p className="text-xs text-muted mt-1">{doc.file_url || 'No file URL available'}</p>
                    </div>
                    <span className="text-[10px] uppercase font-semibold px-2 py-1 rounded border border-border/60 text-muted">{statusPill(String(doc.status || profile.kyc_status))}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-border/50 bg-card/40 p-4">
                <p className="text-sm text-muted">No per-document KYC records available for this user.</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'audit' && (
          <div className="bg-surface border border-border/60 rounded-2xl p-6">
            <h3 className="font-syne font-bold text-lg text-text mb-4">Audit Trail</h3>
            {relatedLoading ? (
              <div className="flex justify-center py-10"><div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
            ) : relatedAudit.length === 0 ? (
              <p className="text-sm text-muted">No audit records found for this user id.</p>
            ) : (
              <div className="space-y-3">
                {relatedAudit.map((log) => (
                  <div key={log.id} className="rounded-xl border border-border/50 bg-card/40 p-4 flex items-start justify-between gap-4">
                    <div>
                      <p className="font-medium text-text">{log.action.replace(/_/g, ' ')}</p>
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
        )}
      </div>

      {/* Admin Action Modal for critical destructive actions */}
      <AdminActionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={handleAction}
        loading={actionLoading}
        title={modalAction === 'ban' ? 'Ban User' : modalAction === 'unban' ? 'Unban User' : 'Reset Password'}
        description={
          modalAction === 'ban' 
            ? `You are about to permanently ban ${profile.full_name}. They will immediately lose access to all active projects and escrow funds.` 
            : modalAction === 'unban' ? `Restore access for ${profile.full_name}.` 
            : `Send a forced password reset email to ${profile.email}.`
        }
        actionLabel={modalAction === 'ban' ? 'Ban User' : modalAction === 'unban' ? 'Unban User' : 'Send Reset Link'}
        isDestructive={modalAction === 'ban'}
        requireConfirmationText={modalAction === 'ban'}
        confirmationPhrase={`Ban ${profile.full_name}`}
      />
    </div>
  )
}
