'use client'

import { useRef, useState } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import Link from 'next/link'
import { Search, MapPin, Building2, CheckCircle2, ChevronDown, Filter } from 'lucide-react'

const dummyProjects = [
    { id: '1', title: 'High-rise Commercial Complex', builder: 'Lodha Group', city: 'Mumbai', type: 'commercial', budget: '₹5.5 Cr', duration: '18 Months', milestones: 12 },
    { id: '2', title: 'Luxury Villa Construction', builder: 'Sharma Associates', city: 'Pune', type: 'residential', budget: '₹1.2 Cr', duration: '8 Months', milestones: 6 },
    { id: '3', title: 'IT Park Renovation', builder: 'TechSpace Builders', city: 'Bangalore', type: 'renovation', budget: '₹45 Lakhs', duration: '3 Months', milestones: 4 },
    { id: '4', title: 'Warehouse Shed Erection', builder: 'Apex Industries', city: 'Delhi', type: 'industrial', budget: '₹80 Lakhs', duration: '5 Months', milestones: 5 },
    { id: '5', title: 'Row House Development', builder: 'Prestige Group', city: 'Hyderabad', type: 'residential', budget: '₹2.8 Cr', duration: '12 Months', milestones: 10 },
    { id: '6', title: 'Office Interior Fit-out', builder: 'Workspace Co.', city: 'Pune', type: 'commercial', budget: '₹25 Lakhs', duration: '2 Months', milestones: 3 },
]

export default function BrowseProjectsPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState('all')

  useGSAP(() => {
    // Animate cards on filter change
    const cards = gsap.utils.toArray('.project-card')
    gsap.fromTo(cards, 
        { y: 30, opacity: 0, scale: 0.95 },
        { y: 0, opacity: 1, scale: 1, duration: 0.5, stagger: 0.1, ease: 'back.out(1.2)' }
    )
  }, { scope: containerRef, dependencies: [filter] })

  const filtered = filter === 'all' ? dummyProjects : dummyProjects.filter(p => p.type === filter)

  return (
    <div ref={containerRef} className="space-y-8 pb-12">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8 border-b border-border/70 pb-6">
        <div>
          <h1 className="font-syne font-bold text-3xl text-text">Browse Projects</h1>
          <p className="text-muted text-sm mt-1">Find high-value escrow-secured projects matching your expertise.</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-surface border border-border/70 rounded-2xl p-4 flex flex-col md:flex-row gap-4 items-center justify-between shadow-sm">
          <div className="flex items-center w-full md:w-auto bg-card border border-border/70 rounded-xl px-4 py-2 focus-within:border-primary/50 transition-colors">
              <Search className="w-5 h-5 text-muted mr-3" />
              <input type="text" placeholder="Search projects, cities..." className="bg-transparent text-text outline-none text-sm w-full md:w-64 placeholder:text-muted" />
          </div>

          <div className="flex gap-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 custom-scrollbar">
              <button className="flex items-center gap-2 text-muted bg-card border border-border/70 px-4 py-2 rounded-xl text-sm font-medium"><Filter className="w-4 h-4" /> More Filters</button>
              
              <div className="h-8 w-px bg-border/50 mx-2 self-center hidden md:block" />

              {['all', 'residential', 'commercial', 'industrial', 'renovation'].map(f => (
                  <button 
                      key={f} 
                      onClick={() => setFilter(f)}
                      className={`capitalize px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${filter === f ? 'bg-primary/10 border border-primary/20 text-primary' : 'bg-card border border-transparent text-muted hover:text-text hover:bg-surface'}`}
                  >
                      {f}
                  </button>
              ))}
          </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map(proj => (
              <div key={proj.id} className="project-card bg-card border border-border/80 hover:border-primary/40 rounded-2xl p-6 transition-colors shadow-sm hover:shadow-[0_4px_20px_rgba(245,166,35,0.05)] group flex flex-col h-full">
                  <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-1.5 bg-primary/10 text-primary px-2.5 py-1 rounded-full text-xs font-bold font-mono tracking-wide">
                          <CheckCircle2 className="w-3.5 h-3.5" /> ESCROW SECURED
                      </div>
                  </div>
                  
                  <h3 className="font-syne font-bold text-xl text-text mb-1 group-hover:text-primary transition-colors">{proj.title}</h3>
                  <p className="text-sm text-muted mb-4 flex items-center gap-1.5"><Building2 className="w-4 h-4" /> {proj.builder}</p>

                  <div className="flex items-center gap-4 text-xs font-medium text-text mt-auto mb-6 bg-surface p-3 rounded-xl border border-border/70">
                      <div className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-muted" /> {proj.city}</div>
                      <div className="w-1 h-1 bg-border rounded-full" />
                      <div className="text-muted">{proj.duration}</div>
                      <div className="w-1 h-1 bg-border rounded-full" />
                      <div className="text-muted">{proj.milestones} Stages</div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border/70 pt-4">
                      <div>
                          <p className="text-xs text-muted mb-0.5">Project Budget</p>
                          <p className="font-mono font-bold text-lg text-text leading-none">{proj.budget}</p>
                      </div>
                      <Link
                          href="/contractor/browse"
                          className="inline-flex bg-transparent border border-primary hover:bg-primary text-primary hover:text-bg font-bold px-4 py-2 rounded-lg text-sm transition-all group-hover:shadow-[0_0_15px_rgba(245,166,35,0.2)]"
                      >
                          View & Apply
                      </Link>
                  </div>
              </div>
          ))}
      </div>

      {filtered.length === 0 && (
          <div className="text-center py-20 bg-surface rounded-2xl border border-border/70 border-dashed">
              <p className="text-muted text-lg">No projects found matching that filter.</p>
          </div>
      )}

    </div>
  )
}
