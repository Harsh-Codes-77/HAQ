'use client'

import { useRef, useState, useEffect } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { Search, ShieldAlert, Download, Server, Clock } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AdminGuard } from '@/components/ui/AdminGuard'

interface AuditLog {
  id: string
  admin_id: string
  admin_name: string
  admin_role: string
  action: string
  resource_type: string
  resource_id: string
  details: Record<string, unknown>
  ip_address: string
  created_at: string
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function AdminAuditPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()

  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [resourceFilter, setResourceFilter] = useState('all')

  useEffect(() => {
    const fetchLogs = async () => {
      if (!user?.id) return
      setLoading(true)
      try {
        const res = USE_DUMMY_DATA
          ? { data: { message: 'stub' } }
          : await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/audit`, {
              headers: { Authorization: `Bearer ${user.id}` },
              params: { resource_type: resourceFilter }
            })
        
        if (res.data.message === 'stub') {
          // Dummy data for stub
          setLogs([
            {
              id: 'aud_1', admin_id: 'usr_sys', admin_name: 'System Root', admin_role: 'super_admin',
              action: 'RESOLVE_DISPUTE', resource_type: 'dispute', resource_id: 'disp_1a',
              details: { winner: 'builder', amount: 500000 }, ip_address: '192.168.1.1',
              created_at: new Date(Date.now() - 3600000).toISOString()
            },
            {
              id: 'aud_2', admin_id: 'usr_rev', admin_name: 'Compliance Bot', admin_role: 'kyc_reviewer',
              action: 'APPROVE_KYC', resource_type: 'user', resource_id: 'usr_xyz',
              details: { documents: ['aadhaar', 'pan'] }, ip_address: '10.0.0.5',
              created_at: new Date(Date.now() - 7200000).toISOString()
            },
            {
              id: 'aud_3', admin_id: 'usr_fin', admin_name: 'Finance Desk', admin_role: 'finance',
              action: 'FORCE_RELEASE_ESCROW', resource_type: 'project', resource_id: 'proj_77',
              details: { amount_released: 120000, context: 'Court order #112' }, ip_address: '10.0.0.12',
              created_at: new Date(Date.now() - 86400000).toISOString()
            }
          ])
        } else {
          setLogs(res.data.logs)
        }
      } catch {
        toast.error('Failed to load audit logs')
      } finally {
        setLoading(false)
      }
    }
    fetchLogs()
  }, [user?.id, resourceFilter])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.log-row', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, logs] })

  const filteredLogs = logs.filter(l => 
    l.action.toLowerCase().includes(search.toLowerCase()) || 
    l.admin_name.toLowerCase().includes(search.toLowerCase()) ||
    l.resource_id.toLowerCase().includes(search.toLowerCase())
  )

  const getActionColor = (action: string) => {
    if (action.includes('DELETE') || action.includes('REJECT') || action.includes('BAN') || action.includes('FORCE')) return 'text-red bg-red/10 border-red/20'
    if (action.includes('CREATE') || action.includes('APPROVE') || action.includes('RESOLVE')) return 'text-green bg-green/10 border-green/20'
    return 'text-blue-500 bg-blue-500/10 border-blue-500/20'
  }

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      toast.error('No logs to export')
      return
    }

    const escapeCsv = (value: unknown) => {
      const stringified = typeof value === 'string' ? value : JSON.stringify(value ?? '')
      return `"${stringified.replace(/"/g, '""')}"`
    }

    const headers = ['timestamp', 'admin_name', 'admin_role', 'action', 'resource_type', 'resource_id', 'ip_address', 'details']
    const rows = filteredLogs.map((log) => [
      new Date(log.created_at).toISOString(),
      log.admin_name,
      log.admin_role,
      log.action,
      log.resource_type,
      log.resource_id,
      log.ip_address,
      JSON.stringify(log.details ?? {}),
    ])

    const csv = [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `admin-audit-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success('Audit CSV exported')
  }

  return (
    <AdminGuard allowedRoles={['super_admin']}>
      <div ref={containerRef} className="space-y-6">
        {/* Header */}
        <div className="border-b border-border/50 pb-6 flex justify-between items-end">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-purple/10 flex items-center justify-center">
                <Server className="w-4 h-4 text-purple" />
              </div>
              <span className="text-xs font-mono font-semibold text-purple uppercase tracking-widest">System Security</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">Tamper-Proof Audit Log</h1>
            <p className="text-muted text-sm mt-1">Immutable record of all administrative actions performed on the platform.</p>
          </div>
          <button
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-card border border-border/50 rounded-xl hover:bg-card/80 transition-colors text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              type="text"
              placeholder="Search by Action, Admin, or Resource ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm placeholder:text-muted/60 focus:outline-none focus:border-primary/50 transition-colors font-mono"
            />
          </div>

          <select
            value={resourceFilter}
            onChange={(e) => setResourceFilter(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer min-w-[180px]"
          >
            <option value="all">All Resources</option>
            <option value="user">Users (user)</option>
            <option value="project">Projects (project)</option>
            <option value="dispute">Disputes (dispute)</option>
            <option value="kyc">KYC (kyc)</option>
            <option value="settings">Platform Settings</option>
          </select>
        </div>

        {/* Log Table */}
        <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-6 h-6 rounded-full border-2 border-purple border-t-transparent animate-spin" />
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-20">
              <ShieldAlert className="w-12 h-12 text-border mx-auto mb-4" />
              <p className="font-syne font-semibold text-lg text-text">No audit logs found</p>
              <p className="text-muted text-sm mt-1">No matching administrative actions.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                    <th className="px-6 py-4 font-medium border-b border-border/50">Timestamp</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Admin</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Action</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Resource Target</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Payload Metrics</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="log-row hover:bg-card/50 transition-colors group">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                           <Clock className="w-3.5 h-3.5 text-muted" />
                           <span className="font-mono text-xs text-text/80">
                             {new Date(log.created_at).toLocaleString('en-IN', { month:'short', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit' })}
                           </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-sm text-text">{log.admin_name}</p>
                        <p className="text-xs text-muted font-mono capitalize">{log.admin_role} • {log.ip_address}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-widest border ${getActionColor(log.action)}`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs font-mono text-muted uppercase tracking-wider">{log.resource_type}</p>
                        <p className="text-sm font-mono text-text truncate max-w-[150px]" title={log.resource_id}>{log.resource_id}</p>
                      </td>
                      <td className="px-6 py-4">
                        <div className="bg-black/50 border border-border/50 rounded-lg p-2 max-w-xs overflow-x-auto scrollbar-hide">
                           <pre className="text-[10px] font-mono text-muted leading-tight">
                             {JSON.stringify(log.details, null, 2)}
                           </pre>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminGuard>
  )
}
