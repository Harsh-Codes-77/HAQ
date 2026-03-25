'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { FileSignature, CheckCircle, IndianRupee, ShieldAlert, ArrowRight } from 'lucide-react'
import Link from 'next/link'

export default function ContractorOverview() {
  const containerRef = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    gsap.fromTo('.stat-card', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6,
      stagger: 0.1,
      ease: 'back.out(1.4)',
      delay: 0.1
    })

    gsap.fromTo('.dashboard-section', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6,
      ease: 'power3.out',
      delay: 0.4
    })
    
    // Progress bar animation
    gsap.fromTo('.progress-fill', 
        { width: '0%' }, 
        { width: '85%', duration: 1.5, ease: 'power3.out', delay: 0.8 }
    )
  }, { scope: containerRef })

  return (
    <div ref={containerRef} className="space-y-8">
      
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-6 mb-8 border-b border-border/50 pb-6">
        <div>
          <h1 className="font-syne font-bold text-3xl text-text">Welcome Back</h1>
          <p className="text-muted text-sm mt-1">Here is your earnings and active project summary.</p>
        </div>
        <div className="flex gap-4">
            <Link href="/contractor/projects" className="flex items-center gap-2 bg-card hover:bg-surface border border-border/60 hover:border-primary/50 text-text transition-colors px-5 py-2.5 rounded-xl font-medium text-sm self-start md:self-auto">
                Browse New Projects <ArrowRight className="w-4 h-4 ml-1" />
            </Link>
        </div>
      </div>

      {/* Row 1 — Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Active Projects</p>
            <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                <FileSignature className="w-5 h-5 text-blue-400" />
            </div>
          </div>
          <h3 className="font-syne font-bold text-3xl text-text border-l-2 border-blue-400 pl-3 leading-none">3</h3>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Pending Approvals</p>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5 text-primary" />
            </div>
          </div>
          <h3 className="font-mono font-medium text-3xl text-text border-l-2 border-primary pl-3 leading-none">1</h3>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Total Earned</p>
            <div className="w-10 h-10 rounded-full bg-green/10 flex items-center justify-center">
                <IndianRupee className="w-5 h-5 text-green" />
            </div>
          </div>
          <h3 className="font-mono font-medium text-3xl text-text border-l-2 border-green pl-3 leading-none">₹8.4<span className="text-xl text-muted">L</span></h3>
        </div>

        {/* Profile Completion */}
        <div className="stat-card bg-card border border-primary/30 rounded-2xl p-6 shadow-sm shadow-primary/5 transition-colors flex flex-col justify-center">
          <div className="flex justify-between text-sm mb-3">
              <span className="text-muted font-medium">Profile Completion</span>
              <span className="text-primary font-bold font-mono">85%</span>
          </div>
          <div className="w-full h-2 bg-surface rounded-full overflow-hidden border border-border/50">
              <div className="h-full bg-primary rounded-full progress-fill" style={{ width: '0%' }} />
          </div>
          <p className="text-xs text-muted mt-3 flex items-center gap-1">
              <CheckCircle className="w-3 h-3 text-green" /> Aadhaar Verified
          </p>
        </div>
      </div>

      <div className="dashboard-section bg-gradient-to-r from-surface to-card border border-border/60 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row gap-6 md:items-center justify-between">
          <div className="flex-1">
              <div className="flex items-center gap-2 text-primary font-bold text-sm uppercase tracking-wide mb-2"><ShieldAlert className="w-4 h-4" /> Action Required</div>
              <h3 className="text-xl font-syne font-semibold text-text mb-1">Upload milestone proof</h3>
                <p className="text-muted text-sm max-w-lg">The &quot;Foundation Level&quot; milestone for Sharma Residence is due tomorrow. Please record a short unedited video and upload it to request your ₹4,90,000 release.</p>
          </div>
          <Link href="/contractor/milestones" className="bg-text text-bg hover:bg-muted font-bold px-6 py-3 rounded-xl transition-all shadow-[0_4px_15px_rgba(255,255,255,0.05)] whitespace-nowrap text-sm text-center">
              Submit Proof Now
          </Link>
      </div>

    </div>
  )
}
