'use client'

import { useRef, useState, useEffect, use } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { 
  ArrowLeft, Ban, ShieldAlert, Key, UserCheck, 
  MapPin, Phone, Mail, FileCheck, ClipboardList, Wallet, FolderKanban, Shield
} from 'lucide-react'
import axios from 'axios'
import ConfirmModal from '@/components/ui/ConfirmModal'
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

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function UserDeepProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const userId = resolvedParams.id
  
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  const router = useRouter()
  
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')

  const [modalOpen, setModalOpen] = useState(false)
  const [modalAction, setModalAction] = useState<'ban' | 'unban' | 'suspend' | 'reset_password'>('ban')
  const [actionLoading, setActionLoading] = useState(false)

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
        const res = USE_DUMMY_DATA
          ? { data: { message: 'stub' } }
          : await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/users/${userId}/full`, {
              headers: { Authorization: `Bearer ${user.id}` }
            })
        
        // Mock data if stub returned
        if (res.data.message === 'stub') {
          setProfile({
            id: userId,
            clerk_id: 'user_2xyz',
            full_name: 'Rahul Sharma',
            email: 'rahul.s@example.com',
            role: 'contractor',
            phone: '+91 98765 43210',
            city: 'Mumbai',
            state: 'MH',
            address: 'Andheri West',
            rating: 4.8,
            total_reviews: 24,
            is_active: true,
            created_at: new Date().toISOString(),
            kyc_status: 'pending',
            metrics: {
              total_projects: 12,
              active_projects: 3,
              total_escrow_volume: 4500000,
              open_disputes: 0
            }
          })
        } else {
          setProfile(res.data.user)
        }
      } catch (err) {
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

  const handleAction = async () => {
    setActionLoading(true)
    try {
      // Stubbed network calls
      await new Promise(r => setTimeout(r, 1000))
      
      if (modalAction === 'ban' && profile) {
        setProfile({ ...profile, is_active: false })
        toast.success('User banned successfully')
      } else if (modalAction === 'unban' && profile) {
        setProfile({ ...profile, is_active: true })
        toast.success('User restored successfully')
      } else if (modalAction === 'reset_password') {
        toast.success('Password reset email triggered via Clerk')
      }
      
      setModalOpen(false)
    } catch (err) {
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
                  <p className="font-bold text-xl">₹{(profile.metrics.total_escrow_volume/100000).toFixed(1)}L</p>
                </div>
                <div className="bg-card/50 rounded-xl p-4 border border-border/30">
                  <p className="text-xs text-muted uppercase tracking-wider mb-1">Disputes</p>
                  <p className="font-bold text-xl text-red">{profile.metrics.open_disputes}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Other tabs would fetch and display their specific data */}
        {activeTab !== 'overview' && (
          <div className="bg-surface border border-border/60 rounded-2xl p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-card flex items-center justify-center mx-auto mb-4 border border-border/50">
              <FolderKanban className="w-8 h-8 text-muted/50" />
            </div>
            <h3 className="font-syne font-bold text-lg text-text">Data Not Connected</h3>
            <p className="text-sm text-muted max-w-sm mx-auto mt-2">
              The {tabs.find(t=>t.id===activeTab)?.label.toLowerCase()} module is currently stubbed and pending backend implementation.
            </p>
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
