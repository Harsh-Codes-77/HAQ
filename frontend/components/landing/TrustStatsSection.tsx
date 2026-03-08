'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'

export default function TrustStatsSection() {
  const containerRef = useRef<HTMLElement>(null)

  useGSAP(() => {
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
        },
        y: 40,
        opacity: 0,
        duration: 0.8,
        stagger: 0.15,
        ease: 'back.out(1.2)'
    })

  }, { scope: containerRef })

  return (
    <section ref={containerRef} className="py-24 bg-card border-y border-border/40 relative overflow-hidden">
        {/* Subtle background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl h-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />

      <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-8 divide-x divide-border/30">
        
        <div className="stat-item flex flex-col items-center justify-center text-center px-4">
          <div className="text-4xl md:text-6xl font-syne font-bold text-text mb-2 flex items-center drop-shadow-[0_0_15px_rgba(245,166,35,0.2)]">
            <span className="text-primary/80 mr-1 text-3xl md:text-5xl">₹</span>
            <span className="trust-counter" data-target="24.5">0</span>
            <span className="text-primary/80 ml-1 text-3xl md:text-5xl">Cr+</span>
          </div>
          <p className="text-muted text-sm uppercase tracking-widest font-medium">Escrow Processed</p>
        </div>

        <div className="stat-item flex flex-col items-center justify-center text-center px-4">
          <div className="text-4xl md:text-6xl font-syne font-bold text-text mb-2 flex items-center drop-shadow-[0_0_15px_rgba(245,166,35,0.2)]">
            <span className="trust-counter" data-target="500">0</span>
            <span className="text-primary/80 ml-1 text-3xl md:text-5xl">+</span>
          </div>
          <p className="text-muted text-sm uppercase tracking-widest font-medium">Verified Contractors</p>
        </div>

        <div className="stat-item flex flex-col items-center justify-center text-center px-4">
          <div className="text-4xl md:text-6xl font-syne font-bold text-text mb-2 flex items-center drop-shadow-[0_0_15px_rgba(245,166,35,0.2)]">
            <span className="trust-counter" data-target="98">0</span>
            <span className="text-primary/80 ml-1 text-3xl md:text-5xl">%</span>
          </div>
          <p className="text-muted text-sm uppercase tracking-widest font-medium">Milestone Success Rate</p>
        </div>

        <div className="stat-item flex flex-col items-center justify-center text-center px-4">
          <div className="text-4xl md:text-6xl font-syne font-bold text-text mb-2 flex items-center drop-shadow-[0_0_15px_rgba(245,166,35,0.2)]">
            <span className="trust-counter" data-target="7">0</span>
          </div>
          <p className="text-muted text-sm uppercase tracking-widest font-medium">Max Dispute Days</p>
        </div>

      </div>
    </section>
  )
}
