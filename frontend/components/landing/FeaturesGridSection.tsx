'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { ShieldCheck, Receipt, MessageCircle, Camera, Star } from 'lucide-react'

export default function FeaturesGridSection() {
  const containerRef = useRef<HTMLElement>(null)

  useGSAP(() => {
    gsap.utils.toArray<HTMLElement>('.bento-card').forEach((card, i) => {
      gsap.from(card, {
        scrollTrigger: {
          trigger: card,
          start: 'top 85%',
        },
        y: 40,
        scale: 0.95,
        opacity: 0,
        duration: 0.6,
        delay: (i % 3) * 0.1, // Slight stagger by row position
        ease: 'power3.out'
      })
    })
  }, { scope: containerRef })

  return (
    <section className="py-24 bg-bg" ref={containerRef}>
      <div className="max-w-7xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="font-syne font-bold text-4xl md:text-5xl mb-4">Everything you need to build with trust.</h2>
          <p className="text-muted text-lg max-w-2xl mx-auto">Powerful tools designed specifically for the Indian construction ecosystem.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 auto-rows-[250px]">
          
          {/* Large Card (2 span) - Dashboard */}
          <div className="bento-card md:col-span-2 bg-gradient-to-br from-surface to-card border border-border/60 hover:border-primary/40 transition-colors rounded-3xl p-8 relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 blur-[80px] rounded-full group-hover:bg-primary/20 transition-colors" />
            <h3 className="font-syne text-2xl font-semibold mb-2 text-text">Real-Time Escrow Dashboard</h3>
            <p className="text-muted max-w-md">Track lock-ins, milestone approvals, and releases instantly.</p>
            
            {/* Mini Dashboard Mockup */}
            <div className="absolute -bottom-10 -right-10 w-3/4 h-2/3 bg-bg border border-border rounded-xl shadow-2xl p-4 rotate-[-2deg] group-hover:rotate-0 transition-transform duration-500">
                <div className="flex gap-2 mb-4 border-b border-border/50 pb-2">
                    <div className="w-1/3 h-4 bg-surface rounded" />
                    <div className="w-1/4 h-4 bg-surface rounded" />
                </div>
                <div className="space-y-3">
                    <div className="w-full flex justify-between items-center"><div className="w-1/2 h-3 bg-card rounded" /><div className="w-12 h-4 bg-green/20 rounded-full" /></div>
                    <div className="w-full flex justify-between items-center"><div className="w-2/3 h-3 bg-card rounded" /><div className="w-12 h-4 bg-primary/20 rounded-full" /></div>
                    <div className="w-full flex justify-between items-center"><div className="w-1/3 h-3 bg-card rounded" /><div className="w-12 h-4 bg-surface rounded-full" /></div>
                </div>
            </div>
          </div>

          {/* Small Card - KYC */}
          <div className="bento-card bg-surface border border-border/60 hover:border-border transition-colors rounded-3xl p-8 flex flex-col justify-between">
            <ShieldCheck className="w-10 h-10 text-primary mb-4" />
            <div>
                <h3 className="font-syne text-xl font-semibold mb-2">Aadhaar + GST KYC</h3>
                <p className="text-sm text-muted">100% verified contractors only. No ghost accounts.</p>
            </div>
          </div>

          {/* Small Card - TDS */}
          <div className="bento-card bg-surface border border-border/60 hover:border-border transition-colors rounded-3xl p-8 flex flex-col justify-between">
            <Receipt className="w-10 h-10 text-text mb-4" />
            <div>
                <h3 className="font-syne text-xl font-semibold mb-2">TDS Auto-Deduction</h3>
                <p className="text-sm text-muted">Section 194C compliance handled automatically on payouts.</p>
            </div>
          </div>

          {/* Small Card - WhatsApp */}
          <div className="bento-card bg-surface border border-border/60 hover:border-border transition-colors rounded-3xl p-8 flex flex-col justify-between">
            <MessageCircle className="w-10 h-10 text-green mb-4" />
            <div>
                <h3 className="font-syne text-xl font-semibold mb-2">WhatsApp Alerts</h3>
                <p className="text-sm text-muted">Instant notifications for approvals, payouts, and messages.</p>
            </div>
          </div>

          {/* Large Card (2 span) - Dispute */}
          <div className="bento-card md:col-span-2 bg-gradient-to-tr from-surface to-card border border-border/60 hover:border-red/20 transition-colors rounded-3xl p-8 relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-64 h-64 bg-red/5 blur-[80px] rounded-full group-hover:bg-red/10 transition-colors" />
            <h3 className="font-syne text-2xl font-semibold mb-2 text-text">7-Day Dispute Resolution</h3>
            <p className="text-muted max-w-md mb-6">Objective, proof-based arbitration. Money stays safe in escrow while we review.</p>
            
            <div className="flex items-center gap-0 w-full max-w-lg mt-8 text-xs font-mono font-medium">
                <div className="flex-1 border-t-2 border-primary relative pt-2">
                    <div className="absolute -top-[5px] left-0 w-2 h-2 rounded-full bg-primary" />
                    Raised
                </div>
                <div className="flex-1 border-t-2 border-primary/50 relative pt-2 text-center text-primary">
                    <div className="absolute -top-[5px] left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-primary border-2 border-bg box-content" />
                    Reviewing Evidence
                </div>
                <div className="flex-1 border-t-2 border-surface relative pt-2 text-right text-muted">
                    <div className="absolute -top-[5px] right-0 w-2 h-2 rounded-full bg-surface" />
                    Resolved (Max 7 Days)
                </div>
            </div>
          </div>

          {/* Small Card - Proof Upload */}
          <div className="bento-card bg-surface border border-border/60 hover:border-border transition-colors rounded-3xl p-8 flex flex-col justify-between">
            <Camera className="w-10 h-10 text-blue-400 mb-4" />
            <div>
                <h3 className="font-syne text-xl font-semibold mb-2">Visual Proofs</h3>
                <p className="text-sm text-muted">Mandatory photo/video uploads before milestone request.</p>
            </div>
          </div>

          {/* Large Card (2 span) - Ratings */}
          <div className="bento-card md:col-span-2 bg-card border border-border/60 rounded-3xl p-8 flex flex-col md:flex-row gap-8 items-center justify-between overflow-hidden">
            <div className="md:w-1/2">
                <h3 className="font-syne text-2xl font-semibold mb-2">Merit-Based Ratings</h3>
                <p className="text-muted mb-4">Contractors build reputation. Builders get quality work.</p>
                <div className="flex items-center gap-1 text-primary">
                    <Star className="w-5 h-5 fill-current" />
                    <Star className="w-5 h-5 fill-current" />
                    <Star className="w-5 h-5 fill-current" />
                    <Star className="w-5 h-5 fill-current" />
                    <Star className="w-5 h-5 fill-current opacity-30" />
                    <span className="text-text font-bold ml-2">4.8/5 Avg Rating</span>
                </div>
            </div>
            
            <div className="md:w-1/2 w-full space-y-3 relative">
                <div className="absolute -left-12 -right-4 top-0 bottom-0 bg-gradient-to-r from-card via-transparent to-transparent z-10 pointer-events-none" />
                <div className="bg-surface border border-border/50 rounded-xl p-4 opacity-70 translate-x-8">
                  <p className="text-xs text-text italic">&ldquo;Completed foundation perfectly on time.&rdquo;</p>
                </div>
                <div className="bg-surface border border-primary/20 rounded-xl p-4 shadow-lg scale-105 z-20 relative">
                  <p className="text-sm text-text font-medium mb-1">&ldquo;Best finish quality I&apos;ve seen in Pune.&rdquo;</p>
                    <p className="text-xs text-muted">— Builder ID: #4829</p>
                </div>
                <div className="bg-surface border border-border/50 rounded-xl p-4 opacity-70 translate-x-4">
                  <p className="text-xs text-text italic">&ldquo;Very professional electrical work.&rdquo;</p>
                </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  )
}
