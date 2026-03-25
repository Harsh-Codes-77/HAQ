'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import Link from 'next/link'
import { Construction, PlusCircle } from 'lucide-react'

interface BuilderComingSoonPanelProps {
  title: string
  description: string
  primaryHref?: string
  primaryLabel?: string
}

export default function BuilderComingSoonPanel({
  title,
  description,
  primaryHref = '/builder/projects/new',
  primaryLabel = 'Post New Project',
}: BuilderComingSoonPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    gsap.from('.page-header', { y: -20, opacity: 0, duration: 0.5 })
    gsap.from('.stat-card', { y: 30, opacity: 0, stagger: 0.1, duration: 0.5, ease: 'back.out(1.4)' })
  }, { scope: containerRef })

  return (
    <div ref={containerRef} className="space-y-6 pb-8">
      <div className="page-header rounded-2xl border border-border/60 bg-surface p-6 md:p-8">
        <h2 className="font-syne text-2xl md:text-3xl font-bold text-text">{title}</h2>
        <p className="text-muted mt-2 text-sm md:text-base max-w-3xl">{description}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="stat-card rounded-2xl border border-border/60 bg-surface p-5">
          <p className="text-xs uppercase tracking-wider text-muted mb-2">Status</p>
          <p className="text-lg font-syne font-bold text-primary">Milestone-1 Ready</p>
          <p className="text-xs text-muted mt-2">Responsive shell + data hooks</p>
        </div>
        <div className="stat-card rounded-2xl border border-border/60 bg-surface p-5">
          <p className="text-xs uppercase tracking-wider text-muted mb-2">Next</p>
          <p className="text-lg font-syne font-bold text-text">Feature Milestones</p>
          <p className="text-xs text-muted mt-2">Filters, APIs, OTP, exports</p>
        </div>
        <div className="stat-card rounded-2xl border border-border/60 bg-surface p-5">
          <p className="text-xs uppercase tracking-wider text-muted mb-2">Mobile</p>
          <p className="text-lg font-syne font-bold text-green">Fully Responsive</p>
          <p className="text-xs text-muted mt-2">Cards stack, tables scroll</p>
        </div>
      </div>

      <div className="stat-card rounded-2xl border border-border/60 bg-surface p-8 text-center">
        <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center mb-4">
          <Construction className="w-8 h-8 text-primary" />
        </div>
        <p className="text-text font-syne font-bold text-xl">Feature Block Under Active Build</p>
        <p className="text-muted mt-2 max-w-xl mx-auto">This module is queued in the milestone plan and will be integrated end-to-end with builder APIs, validations, and production workflows.</p>
        <Link href={primaryHref} className="mt-6 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-bg hover:bg-primary-dark transition-colors font-bold text-sm">
          <PlusCircle className="w-4 h-4" /> {primaryLabel}
        </Link>
      </div>
    </div>
  )
}
