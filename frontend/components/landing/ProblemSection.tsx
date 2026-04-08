'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { XCircle, CheckCircle } from 'lucide-react'

export default function ProblemSection() {
  const containerRef = useRef<HTMLElement>(null)

  useGSAP(() => {
    // Reveal cards on scroll
    gsap.utils.toArray<HTMLElement>('.reveal-row').forEach((row) => {
      gsap.from(row.children, {
        scrollTrigger: {
          trigger: row,
          start: 'top 85%',
        },
        x: (index) => index === 0 ? -50 : 50,
        opacity: 0,
        duration: 0.8,
        stagger: 0.2, // Left then right
        ease: 'power3.out'
      })
    })

    gsap.from('.problem-header', {
      scrollTrigger: {
        trigger: containerRef.current,
        start: 'top 80%',
      },
      y: 40,
      opacity: 0,
      duration: 0.8,
      ease: 'power3.out'
    })
  }, { scope: containerRef })

  const comparisons = [
    {
      old: "Builder holds full advance",
      new: "Funds locked in secure escrow",
    },
    {
      old: "Contractor waits months for payment",
      new: "Instant release on milestone approval",
    },
    {
      old: "No accountability for delays",
      new: "Milestone-linked timeline enforcement",
    },
    {
      old: "Disputes go unresolved forever",
      new: "7-day DROITS arbitration guarantee",
    },
    {
      old: "No paper trail",
      new: "Full digital audit trail",
    }
  ]

  return (
    <section ref={containerRef} className="py-24 bg-surface/50 border-y border-border/50">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-16 problem-header">
          <h2 className="font-syne font-bold text-4xl md:text-5xl mb-4">Construction payments are broken in India.</h2>
          <p className="text-muted text-lg max-w-2xl mx-auto">See why builders and contractors are ditching the traditional model for DROITS secure escrow system.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-8 relative">
          {/* Vertical divider on desktop */}
          <div className="hidden md:block absolute left-1/2 top-4 bottom-4 w-px bg-border/50 -translate-x-1/2" />

          {/* Headers */}
          <div className="hidden md:block text-center font-syne font-semibold text-red opacity-80 mb-2">THE OLD WAY</div>
          <div className="hidden md:block text-center font-syne font-semibold text-green opacity-80 mb-2">THE DROITS WAY</div>

          {comparisons.map((item, i) => (
            <div key={i} className="reveal-row contents md:grid md:grid-cols-2 md:col-span-2 gap-4 lg:gap-8">
              {/* Old Way Card */}
              <div className="bg-red/5 border border-red/10 rounded-2xl p-6 flex items-start gap-4 hover:bg-red/10 transition-colors">
                <XCircle className="w-6 h-6 text-red mt-0.5 shrink-0 opacity-70" />
                <p className="text-text/80">{item.old}</p>
              </div>

              {/* New Way Card */}
              <div className="bg-green/5 border border-green/20 rounded-2xl p-6 flex items-start gap-4 hover:bg-green/10 transition-colors">
                <CheckCircle className="w-6 h-6 text-green mt-0.5 shrink-0 shadow-sm" />
                <p className="text-text font-medium">{item.new}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
