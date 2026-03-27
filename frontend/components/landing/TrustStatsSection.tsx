'use client'

import { useEffect, useRef, useState } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { defaultLandingStats, fetchLandingStats } from '@/lib/landingStats'

export default function TrustStatsSection() {
  const containerRef = useRef<HTMLElement>(null)
  const [stats, setStats] = useState(defaultLandingStats)

  useEffect(() => {
    const controller = new AbortController()

    fetchLandingStats(controller.signal).then((data) => {
      setStats(data)
    })

    return () => controller.abort()
  }, [])

  useGSAP(() => {
    gsap.set('.stat-item', { opacity: 1 })

    const counters = gsap.utils.toArray('.trust-counter') as HTMLElement[]
    
    counters.forEach(counter => {
      const targetStr = counter.getAttribute('data-target') || '0'
      const target = parseFloat(targetStr.replace(/,/g, ''))
      const isDecimal = targetStr.includes('.')
      
      gsap.to({ val: 0 }, {
        val: target,
        duration: 2.5,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: counter,
          start: 'top 85%',
        },
        onUpdate: function() {
          const currentVal = this.targets()[0].val
          counter.textContent = isDecimal 
            ? currentVal.toFixed(1) 
            : Math.round(currentVal).toLocaleString('en-IN')
        }
      })
    })

    gsap.from('.stat-item', {
        scrollTrigger: {
            trigger: containerRef.current,
            start: 'top 80%',
            once: true,
        },
      y: 16,
      duration: 0.35,
      stagger: 0.08,
      ease: 'power2.out',
    })

  }, { scope: containerRef, dependencies: [stats] })

  return (
    <section ref={containerRef} className="py-20 bg-card border-y border-border/60 relative overflow-hidden">

      <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-8 divide-x divide-border/40">
        
        <div className="stat-item flex flex-col items-center justify-center text-center px-4">
          <div className="text-4xl md:text-6xl font-syne font-bold text-text mb-2 flex items-center">
            <span className="text-primary/80 mr-1 text-3xl md:text-5xl">₹</span>
            <span className="trust-counter" data-target={(stats.total_escrow_processed / 10000000).toFixed(1)}>0</span>
            <span className="text-primary/80 ml-1 text-3xl md:text-5xl">Cr+</span>
          </div>
          <p className="text-muted text-[12px] uppercase tracking-wider font-medium">Escrow Processed</p>
        </div>

        <div className="stat-item flex flex-col items-center justify-center text-center px-4">
          <div className="text-4xl md:text-6xl font-syne font-bold text-text mb-2 flex items-center">
            <span className="trust-counter" data-target={String(stats.verified_contractors)}>0</span>
            <span className="text-primary/80 ml-1 text-3xl md:text-5xl">+</span>
          </div>
          <p className="text-muted text-[12px] uppercase tracking-wider font-medium">Verified Contractors</p>
        </div>

        <div className="stat-item flex flex-col items-center justify-center text-center px-4">
          <div className="text-4xl md:text-6xl font-syne font-bold text-text mb-2 flex items-center">
            <span className="trust-counter" data-target={String(stats.milestone_success_rate)}>0</span>
            <span className="text-primary/80 ml-1 text-3xl md:text-5xl">%</span>
          </div>
          <p className="text-muted text-[12px] uppercase tracking-wider font-medium">Milestone Success Rate</p>
        </div>

        <div className="stat-item flex flex-col items-center justify-center text-center px-4">
          <div className="text-4xl md:text-6xl font-syne font-bold text-text mb-2 flex items-center">
            <span className="trust-counter" data-target={String(stats.max_dispute_days)}>0</span>
          </div>
          <p className="text-muted text-[12px] uppercase tracking-wider font-medium">Max Dispute Days</p>
        </div>

      </div>
    </section>
  )
}
