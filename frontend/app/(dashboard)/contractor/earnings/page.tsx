'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { DownloadCloud, CheckCircle2 } from 'lucide-react'
import HAQBadge from '@/components/ui/HAQBadge'

// Dummy Chart Data
const data = [
  { name: 'Jul', earnings: 120000 },
  { name: 'Aug', earnings: 350000 },
  { name: 'Sep', earnings: 0 },
  { name: 'Oct', earnings: 420000 },
  { name: 'Nov', earnings: 280000 },
  { name: 'Dec', earnings: 840000 },
]

// Dummy Transactions
const transactions = [
    { id: 'T-84920', date: '2026-03-05', project: 'Sharma Residence', milestone: 'Foundation', amount: '₹4,90,000', tds: '₹4,900', net: '₹4,85,100', status: 'completed' },
    { id: 'T-84811', date: '2026-02-18', project: 'Tech Park Renovation', milestone: 'Final Handover', amount: '₹3,50,000', tds: '₹3,500', net: '₹3,46,500', status: 'completed' },
    { id: 'T-83400', date: '2026-01-10', project: 'Warehouse Shed', milestone: 'Roofing', amount: '₹2,80,000', tds: '₹2,800', net: '₹2,77,200', status: 'completed' },
]

type ChartTooltipProps = {
  active?: boolean
  payload?: Array<{ value: number }>
  label?: string
}

function CustomTooltip({ active, payload, label }: ChartTooltipProps) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card border border-border/60 p-3 rounded-lg shadow-xl">
        <p className="text-muted text-xs mb-1 font-medium">{label}</p>
        <p className="text-primary font-mono font-bold text-lg">₹{payload[0].value.toLocaleString('en-IN')}</p>
      </div>
    )
  }
  return null
}

export default function EarningsPage() {
  const containerRef = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    gsap.fromTo('.chart-card', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out', delay: 0.1 })
    gsap.fromTo('.tx-card', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out', delay: 0.3 })
  }, { scope: containerRef })

  return (
    <div ref={containerRef} className="space-y-8 pb-12">
      <div className="mb-8 border-b border-border/50 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-syne font-bold text-3xl text-text">Earnings & Payouts</h1>
          <p className="text-muted text-sm mt-1">Track your guaranteed escrow payouts over time.</p>
        </div>
        <button className="flex items-center justify-center gap-2 bg-surface border border-border/80 hover:border-primary hover:text-primary text-text px-4 py-2 rounded-xl text-sm font-medium transition-colors w-full md:w-auto">
            <DownloadCloud className="w-4 h-4" /> Export Report
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="md:col-span-1 flex flex-col gap-6">
              <div className="bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 rounded-2xl p-6 shadow-sm">
                  <p className="text-xs text-primary font-bold uppercase tracking-wider mb-2">Total Earned (YTD)</p>
                  <div className="text-4xl font-mono font-bold text-text mb-4 text-shadow-sm flex items-start">
                    <span className="text-primary/80 mr-1 text-2xl mt-1">₹</span>8.4<span className="text-xl text-muted mt-2 ml-1">Lakhs</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted font-medium bg-surface/50 border border-border/60 w-fit px-2.5 py-1 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5 text-green" /> Settled successfully
                  </div>
              </div>

              <div className="bg-surface border border-border/60 rounded-2xl p-6 shadow-sm">
                  <p className="text-xs text-muted font-bold uppercase tracking-wider mb-2">TDS Deducted (1%)</p>
                  <p className="text-2xl font-mono font-medium text-text">₹8,400</p>
                  <p className="text-xs text-muted mt-3">Certificate available at year end automatically.</p>
              </div>
          </div>

          {/* Chart */}
          <div className="md:col-span-3 chart-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm h-full min-h-[300px] flex flex-col">
              <h3 className="font-syne font-semibold text-lg text-text mb-6">Earnings Overview</h3>
              <div className="flex-1 w-full min-h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                        <defs>
                            <linearGradient id="colorEarnings" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#F5A623" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#F5A623" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `₹${value/1000}k`} />
                        <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(245,166,35,0.2)', strokeWidth: 2 }} />
                        <Line type="monotone" dataKey="earnings" stroke="#F5A623" strokeWidth={3} dot={{ r: 4, fill: '#111', stroke: '#F5A623', strokeWidth: 2 }} activeDot={{ r: 6, fill: '#F5A623' }} />
                    </LineChart>
                </ResponsiveContainer>
              </div>
          </div>
      </div>

      {/* Transactions Table */}
      <div className="tx-card bg-surface border border-border/60 rounded-2xl overflow-hidden mt-8 shadow-sm">
        <div className="p-6 border-b border-border/50">
          <h3 className="font-syne font-semibold text-xl text-text">Recent Payouts</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                <th className="px-6 py-4 font-medium border-b border-border/50">Txn ID / Date</th>
                <th className="px-6 py-4 font-medium border-b border-border/50">Project & Milestone</th>
                <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Gross Escrow</th>
                <th className="px-6 py-4 font-medium border-b border-border/50 text-right">TDS (1%)</th>
                <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Net Payout</th>
                <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-card/50 transition-colors group">
                  <td className="px-6 py-4">
                    <p className="font-mono font-medium text-text group-hover:text-primary transition-colors">{tx.id}</p>
                    <p className="text-xs text-muted mt-1">{tx.date}</p>
                  </td>
                  <td className="px-6 py-4 leading-normal">
                      <p className="text-sm font-semibold text-text">{tx.project}</p>
                      <p className="text-xs text-muted max-w-[200px] truncate">{tx.milestone}</p>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span className="font-mono text-sm text-text/80">{tx.amount}</span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span className="font-mono text-sm text-red/70">{tx.tds}</span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span className="font-mono font-bold text-sm text-green">{tx.net}</span>
                  </td>
                  <td className="px-6 py-4">
                    <HAQBadge status={tx.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  )
}
