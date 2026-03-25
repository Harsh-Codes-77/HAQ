'use client'

import { useRef, useState, useEffect, useCallback } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { Search, Ban, UserCheck, Filter, Shield, Mail } from 'lucide-react'
import axios from 'axios'
import Link from 'next/link'
import ConfirmModal from '@/components/ui/ConfirmModal'
import toast from 'react-hot-toast'

interface User {
  id: string
  clerk_id: string
  full_name: string
  email: string
  role: string
  rating: number
  total_reviews: number
  is_active: boolean
  city: string
  created_at: string
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function AdminUsersPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  const router = useRouter()

  const [users, setUsers] = useState<User[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const limit = 15

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [modalAction, setModalAction] = useState<'ban' | 'unban'>('ban')
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  const role = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string)

  useEffect(() => {
    if (role && role !== 'admin') router.replace('/builder')
  }, [role, router])

  const fetchUsers = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      if (USE_DUMMY_DATA) {
        const dummyUsers: User[] = [
          {
            id: 'usr_001', clerk_id: 'clerk_001', full_name: 'Rahul Sharma', email: 'rahul.builder@haq.in', role: 'builder',
            rating: 4.7, total_reviews: 18, is_active: true, city: 'Mumbai', created_at: new Date(Date.now() - 90 * 86400000).toISOString(),
          },
          {
            id: 'usr_002', clerk_id: 'clerk_002', full_name: 'BuildIt Contractors', email: 'ops@buildit.in', role: 'contractor',
            rating: 4.9, total_reviews: 36, is_active: true, city: 'Pune', created_at: new Date(Date.now() - 120 * 86400000).toISOString(),
          },
          {
            id: 'usr_003', clerk_id: 'clerk_003', full_name: 'Aman Infra', email: 'admin@amaninfra.in', role: 'builder',
            rating: 4.2, total_reviews: 7, is_active: false, city: 'Delhi', created_at: new Date(Date.now() - 45 * 86400000).toISOString(),
          },
        ]
        setUsers(dummyUsers)
        setTotal(dummyUsers.length)
        return
      }

      const res = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/users`, {
        headers: { Authorization: `Bearer ${user.id}` },
        params: { role: roleFilter, status: statusFilter, search, page, limit }
      })
      setUsers(res.data.users || [])
      setTotal(res.data.total || 0)
    } catch (err) {
      console.error('Failed to fetch users:', err)
      toast.error('Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [user?.id, roleFilter, statusFilter, search, page])

  useEffect(() => { fetchUsers() }, [fetchUsers])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.user-row', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out'
    })
  }, { scope: containerRef, dependencies: [loading, users] })

  const openBanModal = (u: User) => {
    setSelectedUser(u)
    setModalAction('ban')
    setModalOpen(true)
  }

  const openUnbanModal = (u: User) => {
    setSelectedUser(u)
    setModalAction('unban')
    setModalOpen(true)
  }

  const handleConfirm = async () => {
    if (!selectedUser) return
    setActionLoading(true)
    try {
      const endpoint = modalAction === 'ban' ? 'ban' : 'unban'
      if (!USE_DUMMY_DATA) {
        await axios.put(
          `${process.env.NEXT_PUBLIC_API_URL}/api/admin/users/${selectedUser.id}/${endpoint}`,
          {},
          { headers: { Authorization: `Bearer ${user?.id}` } }
        )
      }
      toast.success(`User ${modalAction === 'ban' ? 'banned' : 'unbanned'} successfully`)
      setModalOpen(false)
      fetchUsers()
    } catch (err) {
      toast.error(`Failed to ${modalAction} user`)
    } finally {
      setActionLoading(false)
    }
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
          <h1 className="font-syne font-bold text-3xl text-text">Manage Users</h1>
          <p className="text-muted text-sm mt-1">View, search, ban and unban builders & contractors.</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            type="text"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm placeholder:text-muted/60 focus:outline-none focus:border-primary/50 transition-colors"
          />
        </div>

        <div className="flex gap-3">
          <select
            value={roleFilter}
            onChange={(e) => { setRoleFilter(e.target.value); setPage(1) }}
            className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer"
          >
            <option value="all">All Roles</option>
            <option value="builder">Builders</option>
            <option value="contractor">Contractors</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="banned">Banned</option>
          </select>
        </div>
      </div>

      {/* Results count */}
      <p className="text-xs text-muted font-mono">{total} users found</p>

      {/* Users Table */}
      <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-muted text-sm">No users found matching your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                  <th className="px-6 py-4 font-medium border-b border-border/50">User</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Role</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Rating</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">City</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50">Joined</th>
                  <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {users.map((u) => (
                  <tr key={u.id} className="user-row hover:bg-card/50 transition-colors group">
                    <td className="px-6 py-4">
                      <Link href={`/admin/users/${u.id}`}>
                        <p className="font-syne font-semibold text-text group-hover:text-primary transition-colors cursor-pointer">{u.full_name || 'Unnamed'}</p>
                      </Link>
                      <div className="flex items-center gap-1 mt-1">
                        <Mail className="w-3 h-3 text-muted" />
                        <p className="text-xs text-muted">{u.email}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold capitalize ${
                        u.role === 'builder'
                          ? 'bg-primary/10 text-primary border border-primary/20'
                          : 'bg-green/10 text-green border border-green/20'
                      }`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono text-sm text-text/80">
                      {u.rating ? `${u.rating} ★` : '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-muted">{u.city || '—'}</td>
                    <td className="px-6 py-4">
                      {/* KYC Status Badge (Mocking kyc_status for now since backend needs join) */}
                      {u.is_active ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-green/10 text-green border border-green/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-green" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-red/10 text-red border border-red/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-red" />
                          Banned
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-muted font-mono">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {u.is_active ? (
                        <button
                          onClick={() => openBanModal(u)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-red hover:text-white hover:bg-red px-3 py-1.5 rounded-lg border border-red/30 transition-all"
                        >
                          <Ban className="w-3.5 h-3.5" /> Ban
                        </button>
                      ) : (
                        <button
                          onClick={() => openUnbanModal(u)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-green hover:text-bg hover:bg-green px-3 py-1.5 rounded-lg border border-green/30 transition-all"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Unban
                        </button>
                      )}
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

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={modalOpen}
        onConfirm={handleConfirm}
        onCancel={() => setModalOpen(false)}
        title={modalAction === 'ban' ? 'Ban User' : 'Unban User'}
        message={
          modalAction === 'ban'
            ? `Are you sure you want to ban "${selectedUser?.full_name}"? They will lose access to the platform immediately.`
            : `Are you sure you want to unban "${selectedUser?.full_name}"? They will regain access to the platform.`
        }
        confirmText={modalAction === 'ban' ? 'Ban User' : 'Unban User'}
        variant={modalAction === 'ban' ? 'danger' : 'warning'}
        loading={actionLoading}
      />
    </div>
  )
}
