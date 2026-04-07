'use client'

import Link from 'next/link'
import { Receipt } from 'lucide-react'

export default function ContractorTDSPage() {
  return (
    <div className="page-content flex flex-col items-center justify-center py-20 text-center">
      <div className="w-16 h-16 rounded-2xl bg-card border border-border/70 flex items-center justify-center mb-5">
        <Receipt className="w-8 h-8 text-muted" />
      </div>
      <h2 className="font-syne text-2xl font-bold text-text">TDS Records</h2>
      <p className="mt-2 text-muted text-sm max-w-sm">
        Your Tax Deducted at Source (TDS) records will appear here. 1% TDS is deducted on each milestone payment as per Indian tax regulations.
      </p>
      <div className="mt-6 rounded-2xl border border-border/70 bg-card p-5 text-left w-full max-w-sm">
        <p className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">Quick Reference</p>
        <div className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-muted">TDS Rate</span>
            <span className="text-text font-semibold">1% (Section 194C)</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Platform Fee</span>
            <span className="text-text font-semibold">2.5% per milestone</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Net Payout</span>
            <span className="text-[#22C55E] font-semibold">96.5% of milestone value</span>
          </div>
        </div>
      </div>
      <Link href="/contractor/earnings" className="mt-4 btn-primary px-4 py-2 text-sm">View Earnings Dashboard</Link>
    </div>
  )
}
