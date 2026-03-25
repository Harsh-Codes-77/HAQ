'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { FolderKanban, Lock, CheckCircle2, IndianRupee, Plus, AlertCircle } from 'lucide-react'
import HAQBadge from '@/components/ui/HAQBadge'
import Link from 'next/link'

export default function BuilderOverview() {
  const containerRef = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    // Stagger in stat cards
    gsap.fromTo('.stat-card', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6,
      stagger: 0.12,
      ease: 'back.out(1.4)',
      delay: 0.1
    })

    // Fade in table
    gsap.fromTo('.projects-table', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6,
      ease: 'power3.out',
      delay: 0.5
    })
  }, { scope: containerRef })

    // Dummy data
    const projects = [
      { id: '1', name: 'Sharma Residence', contractor: 'Ramesh Singh', milestonesText: '2/5', escrow: '₹24,50,000', status: 'in_progress' },
      { id: '2', name: 'Pune Tech Plaza - Floor 3', contractor: 'Not Assigned', milestonesText: '0/8', escrow: '₹0', status: 'open' },
      { id: '3', name: 'Kalyani Villa Extension', contractor: 'Vikas Sharma', milestonesText: '5/5', escrow: '₹8,40,000', status: 'completed' },
      { id: '4', name: 'Industrial Shed Renovation', contractor: 'Apex Builders', milestonesText: '0/4', escrow: '₹42,00,000', status: 'funded' },
    ]

  return (
    <div ref={containerRef} className="space-y-8">
      
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-6 mb-8 border-b border-border/50 pb-6">
        <div>
          <h1 className="font-syne font-bold text-3xl text-text">Dashboard</h1>
          <p className="text-muted text-sm mt-1">Welcome back. Here is what&apos;s happening today.</p>
        </div>
        <div className="flex gap-4">
            <Link href="/builder/projects/new" className="bg-primary hover:bg-primary-dark text-bg px-5 py-2.5 rounded-xl font-bold text-sm transition-colors shadow-[0_4px_15px_rgba(245,166,35,0.2)] flex items-center gap-2 self-start md:self-auto">
                <Plus className="w-4 h-4" /> Post New Project
            </Link>
        </div>
      </div>

      {/* Row 1 — Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Total Projects</p>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <FolderKanban className="w-5 h-5 text-primary" />
            </div>
          </div>
          <h3 className="font-syne font-bold text-3xl text-text border-l-2 border-primary pl-3 leading-none">8</h3>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Active Escrow</p>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <Lock className="w-5 h-5 text-primary" />
            </div>
          </div>
          <h3 className="font-mono font-medium text-3xl text-text border-l-2 border-primary pl-3 leading-none">₹34.5<span className="text-xl text-muted">L</span></h3>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Pending Review</p>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <AlertCircle className="w-5 h-5 text-primary" />
            </div>
          </div>
          <h3 className="font-syne font-bold text-3xl text-text border-l-2 border-primary pl-3 leading-none">3</h3>
        </div>

        <div className="stat-card bg-surface border border-border/60 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <p className="text-muted text-sm font-medium">Total Released</p>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <IndianRupee className="w-5 h-5 text-primary" />
            </div>
          </div>
          <h3 className="font-mono font-medium text-3xl text-text border-l-2 border-primary pl-3 leading-none">₹12.0<span className="text-xl text-muted">L</span></h3>
        </div>
      </div>

      {/* Row 2 — Projects Table */}
      <div className="projects-table bg-surface border border-border/60 rounded-2xl overflow-hidden mt-8 shadow-sm">
        <div className="p-6 border-b border-border/50 flex justify-between items-center">
          <h3 className="font-syne font-semibold text-xl text-text">Recent Projects</h3>
          <Link href="/builder/projects" className="text-sm font-medium text-primary hover:text-primary-dark transition-colors">View All →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-card/50 text-muted font-mono text-xs tracking-wider uppercase">
                <th className="px-6 py-4 font-medium border-b border-border/50">Project Name</th>
                <th className="px-6 py-4 font-medium border-b border-border/50">Contractor</th>
                <th className="px-6 py-4 font-medium border-b border-border/50">Milestones</th>
                <th className="px-6 py-4 font-medium border-b border-border/50">Escrow Locked</th>
                <th className="px-6 py-4 font-medium border-b border-border/50">Status</th>
                <th className="px-6 py-4 font-medium border-b border-border/50 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {projects.map((proj) => (
                <tr key={proj.id} className="hover:bg-card/50 transition-colors group">
                  <td className="px-6 py-4">
                    <p className="font-syne font-semibold text-text group-hover:text-primary transition-colors">{proj.name}</p>
                    <p className="text-xs text-muted font-mono mt-1">ID: #{proj.id}</p>
                  </td>
                  <td className="px-6 py-4 text-sm text-text/80">{proj.contractor}</td>
                  <td className="px-6 py-4 text-sm text-muted">
                    <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-green" /> {proj.milestonesText}</span>
                  </td>
                  <td className="px-6 py-4 font-mono text-sm text-text/90 font-medium">{proj.escrow}</td>
                  <td className="px-6 py-4">
                    <HAQBadge status={proj.status} />
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link href={`/builder/projects/${proj.id}`} className="text-xs font-bold text-primary hover:text-bg hover:bg-primary px-3 py-1.5 rounded-lg border border-primary transition-all">
                      Manage
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      
      {/* Mobile Actions */}
      <div className="md:hidden pt-4">
        <Link href="/builder/projects/new" className="w-full flex justify-center items-center gap-2 bg-primary text-bg px-5 py-3 rounded-xl font-bold text-sm shadow-[0_4px_15px_rgba(245,166,35,0.2)]">
            <Plus className="w-4 h-4" /> Post New Project
        </Link>
      </div>

    </div>
  )
}
