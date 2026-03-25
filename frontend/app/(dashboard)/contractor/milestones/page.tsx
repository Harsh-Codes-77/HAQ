'use client'

import { useRef, useState } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { Camera, Image as ImageIcon, UploadCloud, CheckCircle2, AlertCircle } from 'lucide-react'

// Dummy Data
const dummyMilestones = [
  { id: '1', projectTitle: 'Sharma Residence', milestoneTitle: 'Foundation Level', amount: '₹4,90,000', deadline: 'Tomorrow', status: 'in_progress' },
  { id: '2', projectTitle: 'Sharma Residence', milestoneTitle: 'Plinth Beam Level', amount: '₹3,50,000', deadline: 'Next Week', status: 'pending' },
  { id: '3', projectTitle: 'Pune Tech Plaza', milestoneTitle: 'Site Clearance', amount: '₹1,20,000', deadline: 'Overdue', status: 'in_progress' }
]

export default function SubmitMilestonePage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [selectedMilestone, setSelectedMilestone] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  
  useGSAP(() => {
    gsap.fromTo('.milestone-card', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5,
      stagger: 0.1,
      ease: 'power2.out',
      delay: 0.1
    })

    if (selectedMilestone) {
        gsap.fromTo('.submission-form', 
            { height: 0, opacity: 0 }, 
            { height: 'auto', opacity: 1, duration: 0.4, ease: 'power2.inOut' }
        )
    }
  }, { scope: containerRef, dependencies: [selectedMilestone] })

  return (
    <div ref={containerRef} className="space-y-8 max-w-4xl pb-12">
      <div className="mb-8 border-b border-border/50 pb-6">
        <h1 className="font-syne font-bold text-3xl text-text">Submit Milestones</h1>
        <p className="text-muted text-sm mt-1">Upload visual proofs to request payout from the escrow account.</p>
      </div>

      <div className="bg-surface border border-border/60 rounded-2xl p-6 shadow-sm mb-6 flex gap-4 items-start">
        <AlertCircle className="w-6 h-6 text-primary shrink-0 mt-0.5" />
        <div>
            <h4 className="font-medium text-text text-sm mb-1">Before you upload:</h4>
                        <p className="text-muted text-xs leading-relaxed">Ensure photos and videos clearly show the completed work as per the milestone description. Blurry or manipulated evidence will result in immediate dispute and potential delay of ₹ release.</p>
        </div>
      </div>

      <div className="space-y-4">
        {dummyMilestones.map(m => (
            <div key={m.id} className="milestone-card bg-card border border-border/60 hover:border-primary/30 rounded-2xl overflow-hidden transition-colors shadow-sm">
                
                {/* Header Row */}
                <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-mono font-medium bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded uppercase tracking-wider">{m.projectTitle}</span>
                            {m.status === 'in_progress' && <span className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]" />}
                        </div>
                        <h3 className="font-syne font-bold text-xl text-text">{m.milestoneTitle}</h3>
                        <div className="flex gap-4 text-xs text-muted mt-2 font-medium">
                            <span>Deadline: <strong className={m.deadline === 'Overdue' ? 'text-red' : 'text-text'}>{m.deadline}</strong></span>
                            <span>Release Amount: <strong className="text-primary font-mono text-sm">{m.amount}</strong></span>
                        </div>
                    </div>

                    <button 
                        onClick={() => setSelectedMilestone(selectedMilestone === m.id ? null : m.id)}
                        disabled={m.status !== 'in_progress'}
                        className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
                            m.status !== 'in_progress' 
                                ? 'bg-surface text-muted border border-border/50 cursor-not-allowed hidden md:block'
                                : selectedMilestone === m.id 
                                    ? 'bg-surface border border-border/80 text-text hover:bg-card'
                                    : 'bg-primary hover:bg-primary-dark text-bg shadow-[0_4px_15px_rgba(245,166,35,0.2)]'
                        }`}
                    >
                        {m.status !== 'in_progress' ? 'Waiting on Previous' : selectedMilestone === m.id ? 'Cancel' : 'Submit Proof'}
                    </button>
                </div>

                {/* Submission Form Area */}
                {selectedMilestone === m.id && (
                    <div className="submission-form bg-surface/50 border-t border-border/50 overflow-hidden">
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                            
                            {/* Drag & Drop File Upload */}
                            <div 
                                className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-colors ${
                                    isDragging ? 'border-primary bg-primary/5' : 'border-border/60 bg-bg hover:border-primary/50'
                                }`}
                                onDragEnter={() => setIsDragging(true)}
                                onDragLeave={() => setIsDragging(false)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => { e.preventDefault(); setIsDragging(false); }}
                            >
                                <div className="flex gap-4 mb-4">
                                    <div className="w-12 h-12 rounded-full bg-card border border-border flex items-center justify-center"><Camera className="w-5 h-5 text-muted" /></div>
                                    <div className="w-12 h-12 rounded-full bg-card border border-border flex items-center justify-center"><ImageIcon className="w-5 h-5 text-muted" /></div>
                                </div>
                                <p className="font-syne font-semibold text-text mb-1"><UploadCloud className="w-4 h-4 inline mr-1 text-primary" /> Drag & drop proofs here</p>
                                <p className="text-xs text-muted max-w-xs">Upload up to 5 photos or 1 short video (max 20MB). Formats: JPG, PNG, MP4</p>
                                <button className="mt-4 text-xs font-bold text-bg bg-text hover:bg-primary hover:text-bg px-4 py-2 rounded-lg transition-colors">Browse Files</button>
                            </div>

                            {/* Description and Submit */}
                            <div className="flex flex-col">
                                <label className="text-xs text-text font-medium mb-2">Completion Notes (Optional)</label>
                                <textarea 
                                    value={description}
                                    onChange={e => setDescription(e.target.value)}
                                    placeholder="Describe any specifics about the completed work..."
                                    className="w-full h-32 bg-bg border border-border/60 text-text rounded-xl p-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all resize-none mb-auto"
                                />
                                <div className="mt-4 flex flex-col gap-3">
                                    <div className="flex items-center gap-2 text-xs text-muted">
                                        <input type="checkbox" id="certify" className="w-3.5 h-3.5 rounded bg-bg border-border text-primary focus:ring-primary focus:ring-offset-bg" />
                                        <label htmlFor="certify">I certify this work is complete and matches the spec.</label>
                                    </div>
                                    <button className="w-full bg-primary hover:bg-primary-dark text-bg py-3 px-4 rounded-xl font-bold text-sm transition-all shadow-[0_4px_15px_rgba(245,166,35,0.2)] flex items-center justify-center gap-2">
                                        <CheckCircle2 className="w-4 h-4" /> Send for Builder Review
                                    </button>
                                </div>
                            </div>

                        </div>
                    </div>
                )}
            </div>
        ))}
      </div>
    </div>
  )
}
