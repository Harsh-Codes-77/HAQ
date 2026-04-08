'use client'
import Link from 'next/link'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { Check } from 'lucide-react'

export default function PricingSection() {
  const containerRef = useRef<HTMLElement>(null)

  useGSAP(() => {
    gsap.from('.pricing-card', {
      scrollTrigger: {
        trigger: containerRef.current,
        start: 'top 80%',
        once: true,
      },
      y: 18,
      duration: 0.35,
      stagger: 0.1,
      ease: 'power2.out',
    })
  }, { scope: containerRef })

  return (
    <section id="pricing" ref={containerRef} className="py-24 bg-surface border-y border-border/60">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="font-syne font-bold text-4xl md:text-5xl mb-4 text-text">Simple, transparent pricing.</h2>
          <p className="text-muted text-[15px]">Contractors pay for access. Builders pay only when value is delivered.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          
          {/* Free Plan */}
          <div className="pricing-card bg-card border border-border hover:border-primary/20 rounded-2xl p-8 flex flex-col transition-all duration-200 hover:-translate-y-0.5">
            <h3 className="text-xl font-syne font-bold text-text mb-2">Basic</h3>
            <p className="text-sm text-muted mb-6 h-10">Essential features for new contractors starting out.</p>
            <div className="mb-8">
                <span className="text-4xl font-bold font-syne text-text">Free</span>
                <span className="text-muted block mt-1">Forever</span>
            </div>
            <ul className="space-y-4 mb-8 flex-1">
                {['Basic listing', '5 project bids/month', 'Standard support', 'Public profile'].map(f => (
                    <li key={f} className="flex items-center gap-3 text-sm text-text/80">
                        <Check className="w-4 h-4 text-primary shrink-0" /> {f}
                    </li>
                ))}
            </ul>
            <Link href="/sign-up?role=contractor" className="w-full py-3 rounded-xl border border-border text-text hover:bg-surface transition-colors font-medium flex justify-center text-center">Get Started</Link>
          </div>

          {/* Pro Plan */}
          <div className="pricing-card bg-card border border-primary/45 relative rounded-2xl p-8 flex flex-col transition-all duration-200 hover:-translate-y-0.5">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-bg px-3 py-1 text-[11px] font-semibold uppercase tracking-wide rounded-full">Most Popular</div>
            <h3 className="text-xl font-syne font-bold text-primary mb-2">Professional</h3>
            <p className="text-sm text-muted mb-6 h-10">For serious contractors looking to grow rapidly.</p>
            <div className="mb-8">
                <span className="text-4xl font-bold font-syne text-text">₹1,499</span>
                <span className="text-muted block mt-1">per month</span>
            </div>
            <ul className="space-y-4 mb-8 flex-1">
                {[
                    'Verified DROITS badge', 
                    'Unlimited project bids', 
                    'Priority listing in search', 
                    'WhatsApp notifications', 
                    'Dedicated support',
                    'Zero setup fees'
                ].map(f => (
                    <li key={f} className="flex items-center gap-3 text-sm text-text/90 font-medium">
                        <Check className="w-4 h-4 text-primary shrink-0" /> {f}
                    </li>
                ))}
            </ul>
            <Link href="/pro-plans" className="w-full py-3 rounded-xl bg-primary hover:bg-primary-dark text-bg transition-colors font-bold flex justify-center text-center">Upgrade to Pro</Link>
          </div>

          {/* Builder Plan */}
          <div className="pricing-card bg-card border border-border hover:border-primary/20 rounded-2xl p-8 flex flex-col transition-all duration-200 hover:-translate-y-0.5">
            <h3 className="text-xl font-syne font-bold text-text mb-2">For Builders</h3>
            <p className="text-sm text-muted mb-6 h-10">Post projects and manage escrow securely.</p>
            <div className="mb-8">
                <span className="text-4xl font-bold font-syne text-text">2.5%</span>
                <span className="text-muted block mt-1">per milestone release</span>
            </div>
            <ul className="space-y-4 mb-8 flex-1">
                {['Free unlimited project posts', 'Secure Razorpay Escrow', '7-Day Dispute Resolution', 'TDS Auto-Deduction', 'Contractor rating system'].map(f => (
                    <li key={f} className="flex items-center gap-3 text-sm text-text/80">
                        <Check className="w-4 h-4 text-green shrink-0" /> {f}
                    </li>
                ))}
            </ul>
            <Link href="/builder/projects/new" className="w-full py-3 rounded-xl border border-border text-text hover:bg-surface transition-colors font-medium flex justify-center text-center">Start Hiring</Link>
          </div>

        </div>
      </div>
    </section>
  )
}
