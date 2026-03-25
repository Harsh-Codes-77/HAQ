'use client'

import { useRef, useState, useEffect } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { Search, Wallet, FileText, Download, TrendingUp, TrendingDown, ArrowRightLeft, Shield } from 'lucide-react'
import axios from 'axios'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { AdminGuard } from '@/components/ui/AdminGuard'
import { RealtimeCounter } from '@/components/ui/RealtimeCounter'

interface EscrowTransaction {
  id: string
  project_id: string
  project_title: string
  builder_id: string
  builder_name: string
  contractor_id: string
  contractor_name: string
  amount: number
  status: 'held' | 'released' | 'refunded' | 'frozen'
  type: 'milestone_fund' | 'milestone_release' | 'dispute_refund' | 'admin_override'
  created_at: string
}

interface EscrowStats {
  total_locked: number
  released_30d: number
  active_escrows: number
  frozen_accounts: number
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

export default function AdminEscrowPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()

  const [transactions, setTransactions] = useState<EscrowTransaction[]>([])
  const [stats, setStats] = useState<EscrowStats>({ total_locked: 0, released_30d: 0, active_escrows: 0, frozen_accounts: 0 })
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')

  useEffect(() => {
    const fetchEscrowData = async () => {
      if (!user?.id) return
      setLoading(true)
      try {
        const res = USE_DUMMY_DATA
          ? { data: { message: 'stub' } }
          : await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/escrow`, {
              headers: { Authorization: `Bearer ${user.id}` },
              params: { status: statusFilter }
            })
        
        if (res.data.message === 'stub') {
          // Dummy data for stubbed endpoint
          setStats({
            total_locked: 45000000,
            released_30d: 12500000,
            active_escrows: 142,
            frozen_accounts: 3
          })
          
          setTransactions([
            {
              id: 'txn_1abc', project_id: 'proj_99', project_title: 'Galaxy Towers Ph 1',
              builder_id: 'usr_b1', builder_name: 'Apex Build',
              contractor_id: 'usr_c1', contractor_name: 'Steelworks Ltd.',
              amount: 500000, status: 'held', type: 'milestone_fund',
              created_at: new Date(Date.now() - 3600000).toISOString()
            },
            {
              id: 'txn_2xyz', project_id: 'proj_42', project_title: 'Sector 15 Villa',
              builder_id: 'usr_b2', builder_name: 'Rahul Sharma',
              contractor_id: 'usr_c2', contractor_name: 'Urban Constructs',
              amount: 1200000, status: 'released', type: 'milestone_release',
              created_at: new Date(Date.now() - 86400000 * 2).toISOString()
            },
            {
              id: 'txn_override', project_id: 'proj_13', project_title: 'Metro Hub Renovation',
              builder_id: 'usr_b3', builder_name: 'City Corp',
              contractor_id: 'usr_c3', contractor_name: 'FastFixers',
              amount: 300000, status: 'refunded', type: 'admin_override',
              created_at: new Date(Date.now() - 86400000 * 5).toISOString()
            }
          ])
        } else {
          setStats(res.data.stats)
          setTransactions(res.data.transactions)
        }
      } catch (err) {
        toast.error('Failed to load escrow data')
      } finally {
        setLoading(false)
      }
    }
    fetchEscrowData()
  }, [user?.id, statusFilter])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.stat-card', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.1, ease: 'power2.out' })
    gsap.fromTo('.txn-row', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out', delay: 0.2 })
  }, { scope: containerRef, dependencies: [loading, transactions, stats] })

  const formatAmount = (val: number) => `₹${val.toLocaleString('en-IN')}`

  const filteredTxns = transactions.filter(t => 
    t.id.toLowerCase().includes(search.toLowerCase()) || 
    t.project_title.toLowerCase().includes(search.toLowerCase())
  )

  const handleExportLedgerCsv = () => {
    if (filteredTxns.length === 0) {
      toast.error('No transactions to export')
      return
    }

    const headers = [
      'transaction_id',
      'project_id',
      'project_title',
      'builder_id',
      'builder_name',
      'contractor_id',
      'contractor_name',
      'amount',
      'status',
      'type',
      'created_at',
    ]
    const escapeCsv = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const rows = filteredTxns.map((txn) => [
      txn.id,
      txn.project_id,
      txn.project_title,
      txn.builder_id,
      txn.builder_name,
      txn.contractor_id,
      txn.contractor_name,
      txn.amount,
      txn.status,
      txn.type,
      new Date(txn.created_at).toISOString(),
    ])

    const csv = [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `escrow-ledger-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success('Escrow ledger exported')
  }

  const handleDownloadReceipt = (txn: EscrowTransaction) => {
    const lines = [
      'HAQ ESCROW RECEIPT',
      `Receipt generated at: ${new Date().toISOString()}`,
      '',
      `Transaction ID: ${txn.id}`,
      `Project: ${txn.project_title} (${txn.project_id})`,
      `Builder: ${txn.builder_name} (${txn.builder_id})`,
      `Contractor: ${txn.contractor_name} (${txn.contractor_id})`,
      `Type: ${txn.type}`,
      `Status: ${txn.status}`,
      `Amount: ${formatAmount(txn.amount)}`,
      `Created At: ${new Date(txn.created_at).toISOString()}`,
    ].join('\n')

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `escrow-receipt-${txn.id}.txt`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <AdminGuard allowedRoles={['super_admin', 'finance']}>
      <div ref={containerRef} className="space-y-6">
        
        {/* Header */}
        <div className="border-b border-border/50 pb-6 flex justify-between items-end">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">
                <Wallet className="w-4 h-4 text-blue-500" />
              </div>
              <span className="text-xs font-mono font-semibold text-blue-500 uppercase tracking-widest">Financials</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">Escrow Health Dashboard</h1>
            <p className="text-muted text-sm mt-1">Monitor platform liquidity, fund routing, and override history.</p>
          </div>
          <button
            onClick={handleExportLedgerCsv}
            disabled={filteredTxns.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-card border border-border/50 rounded-xl hover:bg-card/80 transition-colors text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" /> Export Ledger CSV
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 relative overflow-hidden group">
            <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:scale-110 transition-transform duration-500">
              <Shield className="w-32 h-32" />
            </div>
            <p className="text-xs font-mono text-muted uppercase tracking-widest mb-2 z-10 relative">Total Flow in Escrow</p>
            <h3 className="text-3xl font-syne font-bold text-blue-500 z-10 relative tracking-tighter">
              <RealtimeCounter initialValue={stats.total_locked} value={stats.total_locked} prefix="₹" />
            </h3>
          </div>

          <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 relative overflow-hidden group">
            <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:scale-110 transition-transform duration-500">
              <TrendingUp className="w-32 h-32" />
            </div>
            <p className="text-xs font-mono text-muted uppercase tracking-widest mb-2 z-10 relative">Released (30d)</p>
            <h3 className="text-3xl font-syne font-bold text-green z-10 relative tracking-tighter">
              <RealtimeCounter initialValue={stats.released_30d} value={stats.released_30d} prefix="₹" />
            </h3>
          </div>

          <div className="stat-card bg-card border border-border/50 rounded-2xl p-6">
            <p className="text-xs font-mono text-muted uppercase tracking-widest mb-2">Active Escrows</p>
            <h3 className="text-3xl font-syne font-bold text-text">{stats.active_escrows}</h3>
          </div>

          <div className="stat-card bg-red/5 border border-red/20 rounded-2xl p-6">
            <p className="text-xs font-mono text-red/80 uppercase tracking-widest mb-2">Frozen Accounts</p>
            <h3 className="text-3xl font-syne font-bold text-red">{stats.frozen_accounts}</h3>
            <p className="text-xs text-red/60 mt-2 flex items-center gap-1"><TrendingDown className="w-3 h-3"/> Action Required</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4 mt-8">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              type="text"
              placeholder="Search by Txn ID or Project..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm placeholder:text-muted/60 focus:outline-none focus:border-primary/50 transition-colors"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer min-w-[160px]"
          >
            <option value="all">All Transactions</option>
            <option value="held">Funds Held</option>
            <option value="released">Funds Released</option>
            <option value="refunded">Refunded (Dispute)</option>
            <option value="admin_override">Admin Override</option>
          </select>
        </div>

        {/* Ledger Table */}
        <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-6 h-6 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
            </div>
          ) : filteredTxns.length === 0 ? (
            <div className="text-center py-20">
              <FileText className="w-12 h-12 text-border mx-auto mb-4" />
              <p className="font-syne font-semibold text-lg text-text">No transactions found</p>
              <p className="text-muted text-sm mt-1">Adjust your filters to see more results.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                    <th className="px-6 py-4 font-medium border-b border-border/50">Txn Details</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Flow (Builder → Contractor)</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Amount</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredTxns.map((t) => (
                    <tr key={t.id} className="txn-row hover:bg-card/50 transition-colors group">
                      <td className="px-6 py-4">
                        <p className="font-mono text-xs text-muted mb-1">{t.id}</p>
                        <Link href={`/admin/projects/${t.project_id}`} className="font-syne font-semibold text-text group-hover:text-blue-500 transition-colors">
                          {t.project_title}
                        </Link>
                        <p className="text-xs text-muted mt-1">
                          {new Date(t.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </td>
                      
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex flex-col">
                            <span className="text-sm font-semibold text-text">{t.builder_name}</span>
                            <span className="text-xs text-muted font-mono">{t.builder_id.slice(0,8)}</span>
                          </div>
                          <ArrowRightLeft className={`w-4 h-4 shrink-0 ${t.status === 'refunded' ? 'text-red rotate-180' : 'text-green/50 px-0.5'}`} />
                          <div className="flex flex-col">
                            <span className="text-sm font-semibold text-text">{t.contractor_name}</span>
                            <span className="text-xs text-muted font-mono">{t.contractor_id.slice(0,8)}</span>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-mono font-bold text-text bg-card inline-flex px-2 py-1 rounded-md border border-border/50">
                          {formatAmount(t.amount)}
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold uppercase tracking-wider ${
                          t.status === 'held' ? 'bg-blue-500/10 text-blue-500 border border-blue-500/20' :
                          t.status === 'released' ? 'bg-green/10 text-green border border-green/20' :
                          t.status === 'frozen' ? 'bg-orange-500/10 text-orange-500 border border-orange-500/20' :
                          'bg-red/10 text-red border border-red/20'
                        }`}>
                          {t.status === 'frozen' ? <Shield className="w-3 h-3" /> : <div className={`w-1.5 h-1.5 rounded-full ${t.status === 'held' ? 'bg-blue-500' : t.status === 'released' ? 'bg-green' : 'bg-red'}`} />}
                          {t.status}
                        </span>
                        {t.type === 'admin_override' && (
                          <p className="text-[10px] text-red font-bold uppercase mt-1">Admin Override</p>
                        )}
                      </td>

                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => handleDownloadReceipt(t)}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-card border border-border/50 text-muted hover:text-text hover:border-primary/50 transition-colors"
                          title="Download receipt"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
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
