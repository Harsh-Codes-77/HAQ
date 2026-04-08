'use client'

import { abbreviateAmount } from '@/lib/format'
import { useRef, useState, useEffect, type ChangeEvent } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { resolveApiBase } from '@/lib/api'
import { useUser } from '@clerk/nextjs'
import { FileStack, Search, Download, Upload, CheckCircle2, AlertTriangle, Filter } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import Link from 'next/link'
import { AdminGuard } from '@/components/ui/AdminGuard'

interface TDSLog {
  id: string
  project_id: string
  project_title: string
  builder_id: string
  builder_name: string
  builder_pan: string
  contractor_name: string
  contractor_pan: string
  base_amount: number
  tds_amount: number // Typically 1% or 2%
  tds_rate: number
  status: 'pending' | 'deposited'
  challan_url: string | null
  created_at: string
}

const API_BASE = resolveApiBase()

export default function AdminTDSPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const uploadInputRef = useRef<HTMLInputElement>(null)
  const { user } = useUser()

  const [logs, setLogs] = useState<TDSLog[]>([])
  const [loading, setLoading] = useState(true)
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [selectedUploadId, setSelectedUploadId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  useEffect(() => {
    const fetchTDS = async () => {
      if (!user?.id) return
      setLoading(true)
      try {
        const res = await axios.get(`${API_BASE}/admin/tds`, {
          headers: { Authorization: `Bearer ${user.id}` },
          params: { status: statusFilter }
        })
        setLogs(res.data.logs || [])
      } catch {
        toast.error('Failed to load TDS data')
      } finally {
        setLoading(false)
      }
    }
    fetchTDS()
  }, [user?.id, statusFilter])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.tds-row', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, logs] })

  const formatAmount = (value: number) => abbreviateAmount(Number(value || 0))

  const filteredLogs = logs.filter(l => 
    l.builder_name.toLowerCase().includes(search.toLowerCase()) || 
    l.builder_pan.toLowerCase().includes(search.toLowerCase()) ||
    l.project_title.toLowerCase().includes(search.toLowerCase())
  )

  const pendingCount = logs.filter(l => l.status === 'pending').length
  const totalPendingTDS = logs.filter(l => l.status === 'pending').reduce((acc, l) => acc + l.tds_amount, 0)
  const depositedTDS = logs.filter(l => l.status === 'deposited').reduce((acc, l) => acc + l.tds_amount, 0)

  const handleDownloadReceipt = (log: TDSLog) => {
    const content = [
      'DROITS TDS RECEIPT',
      `Generated At: ${new Date().toISOString()}`,
      '',
      `Entry ID: ${log.id}`,
      `Project: ${log.project_title} (${log.project_id})`,
      `Builder: ${log.builder_name} | PAN: ${log.builder_pan}`,
      `Contractor: ${log.contractor_name} | PAN: ${log.contractor_pan}`,
      `Base Amount: ${abbreviateAmount(log.base_amount)}`,
      `TDS Amount: ${abbreviateAmount(log.tds_amount)}`,
      `TDS Rate: ${log.tds_rate}%`,
      `Status: ${log.status}`,
      `Created At: ${new Date(log.created_at).toISOString()}`,
    ].join('\n')

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `tds-receipt-${log.id}.txt`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success('Receipt downloaded')
  }

  const handleGenerateAutoChallan = async () => {
    if (!user?.id) return
    try {
      const res = await axios.get(`${API_BASE}/admin/tds/export/current`, {
        headers: { Authorization: `Bearer ${user.id}` },
        responseType: 'blob',
      })

      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `tds-auto-challan-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success('Auto challan export generated')
    } catch {
      toast.error('Failed to generate challan export')
    }
  }

  const triggerUploadFor = (logId: string) => {
    setSelectedUploadId(logId)
    uploadInputRef.current?.click()
  }

  const onUploadInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    const logId = selectedUploadId

    if (!file || !logId || !user?.id) {
      e.target.value = ''
      return
    }

    setUploadingId(logId)
    try {
      const res = await axios.put(
        `${API_BASE}/admin/tds/${logId}/mark-deposited`,
        { challan_file_name: file.name },
        { headers: { Authorization: `Bearer ${user.id}` } }
      )

      const challanUrl = res.data?.challan_url || null

      setLogs((prev) =>
        prev.map((log) =>
          log.id === logId
            ? { ...log, status: 'deposited', challan_url: challanUrl }
            : log
        )
      )
      toast.success('Challan uploaded and marked as deposited')
    } catch {
      toast.error('Failed to upload challan')
    } finally {
      setUploadingId(null)
      setSelectedUploadId(null)
      e.target.value = ''
    }
  }

  return (
    <AdminGuard allowedRoles={['super_admin', 'finance']}>
      <div ref={containerRef} className="space-y-6">
        {/* Header */}
        <div className="border-b border-border/50 pb-6 flex justify-between items-end">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">
                <FileStack className="w-4 h-4 text-blue-500" />
              </div>
              <span className="text-xs font-mono font-semibold text-blue-500 uppercase tracking-widest">Taxation & Compliance</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">TDS Management</h1>
            <p className="text-muted text-sm mt-1">Track and manage Tax Deducted at Source for all platform transactions.</p>
          </div>
          <button
             onClick={handleGenerateAutoChallan}
             className="flex items-center gap-2 px-4 py-2 bg-primary text-bg rounded-xl hover:bg-primary/90 transition-colors text-sm font-bold shadow-sm"
          >
             Generate Auto-Challan Zip
          </button>
        </div>

        <input
          ref={uploadInputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          className="hidden"
          onChange={onUploadInputChange}
        />

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
           <div className="bg-surface border border-border/60 rounded-2xl p-5">
             <p className="text-xs font-mono text-muted uppercase tracking-widest mb-1">Pending Challans</p>
             <h3 className="text-3xl font-syne font-bold text-orange-500">{pendingCount}</h3>
           </div>
           <div className="bg-surface border border-border/60 rounded-2xl p-5">
             <p className="text-xs font-mono text-muted uppercase tracking-widest mb-1">TDS to Deposit</p>
             <h3 className="text-3xl font-syne font-bold text-orange-500">{formatAmount(totalPendingTDS)}</h3>
           </div>
           <div className="bg-surface border border-border/60 rounded-2xl p-5 relative overflow-hidden">
             <div className="absolute -right-4 -bottom-4 opacity-[0.03]">
                <FileStack className="w-24 h-24" />
             </div>
             <p className="text-xs font-mono text-muted uppercase tracking-widest mb-1">TDS Deposited (YTD)</p>
             <h3 className="text-3xl font-syne font-bold text-green">{formatAmount(depositedTDS)}</h3>
           </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4 mt-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              type="text"
              placeholder="Search by Builder Name, PAN, or Project..."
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
            <option value="all">All Records</option>
            <option value="pending">Pending Deposit</option>
            <option value="deposited">Deposited</option>
          </select>
        </div>

        {/* TDS Table */}
        <div className="bg-surface border border-border/60 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-6 h-6 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-20">
              <Filter className="w-12 h-12 text-border mx-auto mb-4" />
              <p className="font-syne font-semibold text-lg text-text">No TDS records found</p>
              <p className="text-muted text-sm mt-1">Adjust search filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                    <th className="px-6 py-4 font-medium border-b border-border/50">Date</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Deductor (Builder)</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Deductee (Contractor)</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Base & TDS</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
                    <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="tds-row hover:bg-card/50 transition-colors group">
                      <td className="px-6 py-4">
                        <span className="font-mono text-xs text-text/80">{new Date(log.created_at).toLocaleDateString()}</span>
                        <div className="mt-1">
                           <Link href={`/admin/projects/${log.project_id}`} className="text-xs font-semibold text-primary hover:underline">
                             {log.project_title}
                           </Link>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-sm text-text">{log.builder_name}</p>
                        <p className="text-xs text-muted font-mono uppercase tracking-widest mt-0.5">PAN: {log.builder_pan}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-sm text-text">{log.contractor_name}</p>
                        <p className="text-xs text-muted font-mono uppercase tracking-widest mt-0.5">PAN: {log.contractor_pan}</p>
                      </td>
                      <td className="px-6 py-4">
                         <div className="flex flex-col gap-1">
                            <span className="text-xs text-muted font-mono whitespace-nowrap">Base: {formatAmount(log.base_amount)}</span>
                            <span className="text-sm font-bold text-text bg-card border border-border/50 px-2 py-0.5 rounded inline-block w-max">
                              {formatAmount(log.tds_amount)} <span className="text-[10px] text-muted ml-1">@{log.tds_rate}%</span>
                            </span>
                         </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                          log.status === 'pending' ? 'bg-orange-500/10 text-orange-500 border border-orange-500/20' : 'bg-green/10 text-green border border-green/20'
                        }`}>
                          {log.status === 'pending' ? <AlertTriangle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                          {log.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {log.status === 'pending' ? (
                          <button
                            onClick={() => triggerUploadFor(log.id)}
                            disabled={uploadingId === log.id}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-500 hover:text-bg hover:bg-blue-500 px-3 py-1.5 rounded-lg border border-blue-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Upload className="w-3.5 h-3.5" /> {uploadingId === log.id ? 'Uploading...' : 'Upload Challan'}
                           </button>
                        ) : (
                          <button
                            onClick={() => handleDownloadReceipt(log)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-text px-3 py-1.5 rounded-lg border border-border/50 bg-card transition-all"
                          >
                              <Download className="w-3.5 h-3.5" /> Receipt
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
      </div>
    </AdminGuard>
  )
}
