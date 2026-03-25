'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { gsap, useGSAP } from '@/lib/gsap'
import { ChevronRight, Plus, Trash2, ArrowLeft, Building2 } from 'lucide-react'
// import toast from 'react-hot-toast' // To be added later

type Milestone = { title: string; amount: number; deadline: string }

export default function CreateProjectPage() {
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)
  const router = useRouter()

  // Form State
  const [details, setDetails] = useState({ title: '', description: '', city: '', type: 'residential', endDate: '' })
  const [milestones, setMilestones] = useState<Milestone[]>([
      { title: 'Advance/Mobilization', amount: 0, deadline: '' },
      { title: 'Foundation Level', amount: 0, deadline: '' }
  ])

  // GSAP Step Transition
  useGSAP(() => {
    gsap.fromTo('.step-content', 
      { opacity: 0, x: 50 }, 
      { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }
    )
  }, { scope: formRef, dependencies: [step] })

  const nextStep = () => {
    if (step === 1 && (!details.title || !details.city || !details.endDate)) return // toast.error('Fill required fields')
    setStep(s => Math.min(s + 1, 3))
  }
  const prevStep = () => setStep(s => Math.max(s - 1, 1))

  const addMilestone = () => setMilestones([...milestones, { title: '', amount: 0, deadline: '' }])
  const updateMilestone = (index: number, field: keyof Milestone, value: string | number) => {
    const newM = [...milestones]
    newM[index] = { ...newM[index], [field]: value }
    setMilestones(newM)
  }
  const removeMilestone = (index: number) => {
    if (milestones.length <= 1) return
    setMilestones(milestones.filter((_, i) => i !== index))
  }

  const totalAmount = milestones.reduce((sum, m) => sum + Number(m.amount || 0), 0)
  const haqFee = totalAmount * 0.025 // 2.5%
  const totalPayable = totalAmount + haqFee

  const submitProject = async () => {
    setLoading(true)
    // Here we would call backend to create project, then trigger Razorpay checkout
    // Simulate API call for now
    setTimeout(() => {
        setLoading(false)
        router.push('/builder/projects')
    }, 2000)
  }

  return (
    <div className="max-w-3xl border border-border/60 bg-surface rounded-3xl p-8 md:p-10 shadow-2xl relative overflow-hidden" ref={formRef}>
      
      {/* Background Glow */}
      <div className="absolute -top-32 -right-32 w-96 h-96 bg-primary/10 rounded-full blur-[100px] pointer-events-none" />

      {/* Stepper Header */}
      <div className="flex items-center justify-between mb-12 relative z-10">
        <div className="flex items-center gap-4">
            <button onClick={() => router.push('/builder')} className="p-2 hover:bg-card rounded-xl border border-transparent hover:border-border transition-colors">
                <ArrowLeft className="w-5 h-5 text-muted" />
            </button>
            <div>
                <h1 className="font-syne font-bold text-2xl text-text">Post New Project</h1>
                <p className="text-sm text-muted">Step {step} of 3</p>
            </div>
        </div>
        <div className="flex gap-2">
            {[1, 2, 3].map(s => (
                <div key={s} className={`w-8 h-2 rounded-full transition-colors ${s === step ? 'bg-primary shadow-[0_0_10px_rgba(245,166,35,0.4)]' : s < step ? 'bg-primary/50' : 'bg-card border border-border/50'}`} />
            ))}
        </div>
      </div>

      <div className="step-content relative z-10 min-h-[400px]">
        {/* STEP 1: Details */}
        {step === 1 && (
          <div className="space-y-6">
            <h2 className="font-syne font-semibold text-xl mb-6">1. Project Details</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-muted mb-2">Project Title</label>
                <input 
                  type="text" 
                  value={details.title}
                  onChange={e => setDetails({...details, title: e.target.value})}
                  placeholder="e.g. Sharma Villas Phase 1"
                  className="w-full bg-card border border-border/60 text-text rounded-xl p-4 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all placeholder:text-text/30" 
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-muted mb-2">Description</label>
                <textarea 
                  value={details.description}
                  onChange={e => setDetails({...details, description: e.target.value})}
                  placeholder="Describe the scope of work..."
                  className="w-full bg-card border border-border/60 text-text rounded-xl p-4 min-h-[120px] focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all placeholder:text-text/30 resize-none" 
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-muted mb-2">City</label>
                  <input 
                    type="text" 
                    value={details.city}
                    onChange={e => setDetails({...details, city: e.target.value})}
                    placeholder="e.g. Pune"
                    className="w-full bg-card border border-border/60 text-text rounded-xl p-4 focus:border-primary outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-muted mb-2">Completion Date</label>
                  <input 
                    type="date" 
                    value={details.endDate}
                    onChange={e => setDetails({...details, endDate: e.target.value})}
                    className="w-full bg-card border border-border/60 text-text rounded-xl p-4 focus:border-primary outline-none block" 
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted mb-2 mt-2">Project Type</label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {['residential', 'commercial', 'industrial', 'renovation'].map(type => (
                    <button 
                        key={type}
                        onClick={() => setDetails({...details, type})}
                        className={`p-3 rounded-xl border text-sm capitalize font-medium transition-colors ${details.type === type ? 'bg-primary/10 border-primary text-primary shadow-[0_0_10px_rgba(245,166,35,0.1)]' : 'bg-card border-border/60 text-muted hover:border-text/30'}`}
                    >
                        {type}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Milestones */}
        {step === 2 && (
          <div className="space-y-6">
            <h2 className="font-syne font-semibold text-xl mb-2 items-center flex justify-between">
                2. Define Milestones
                <span className="text-sm font-mono text-primary font-medium bg-primary/10 px-3 py-1 rounded-full border border-primary/20">Total: ₹{totalAmount.toLocaleString('en-IN')}</span>
            </h2>
            <p className="text-muted text-sm mb-6">Break down the project timeline. Escrow funds will be released upon completion of each stage.</p>
            
            <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
              {milestones.map((m, idx) => (
                <div key={idx} className="bg-card border border-border/60 rounded-xl p-5 relative group hover:border-border transition-colors">
                  <div className="absolute -left-2.5 -top-2.5 w-6 h-6 rounded-full bg-surface border border-border/50 flex items-center justify-center text-xs font-mono font-bold text-primary shadow-sm z-10">{idx + 1}</div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-5">
                        <label className="text-xs text-muted mb-1 block">Milestone Name</label>
                        <input type="text" value={m.title} onChange={e => updateMilestone(idx, 'title', e.target.value)} placeholder="e.g. Plastering" className="w-full bg-transparent border-b border-border/60 focus:border-primary text-text px-0 py-2 outline-none text-sm transition-colors" />
                    </div>
                    <div className="md:col-span-3">
                        <label className="text-xs text-muted mb-1 block">Amount (₹)</label>
                        <input type="number" value={m.amount || ''} onChange={e => updateMilestone(idx, 'amount', Number(e.target.value))} placeholder="Amount" className="w-full bg-transparent border-b border-border/60 focus:border-primary text-text px-0 py-2 outline-none text-sm font-mono appearance-none" />
                    </div>
                    <div className="md:col-span-3">
                        <label className="text-xs text-muted mb-1 block">Estimated Deadline</label>
                        <input type="date" value={m.deadline} onChange={e => updateMilestone(idx, 'deadline', e.target.value)} className="w-full bg-transparent border-b border-border/60 focus:border-primary text-text px-0 py-2 outline-none text-sm block" />
                    </div>
                    <div className="md:col-span-1 flex items-end justify-end pb-2">
                        <button onClick={() => removeMilestone(idx)} disabled={milestones.length <= 1} className="p-2 text-muted hover:text-red hover:bg-red/10 rounded-lg transition-colors disabled:opacity-30">
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button onClick={addMilestone} className="w-full py-4 border-2 border-dashed border-border/60 hover:border-primary/50 text-muted hover:text-primary rounded-xl flex items-center justify-center gap-2 transition-colors text-sm font-semibold mt-4">
                <Plus className="w-4 h-4" /> Add Another Milestone
            </button>
          </div>
        )}

        {/* STEP 3: Review */}
        {step === 3 && (
          <div className="space-y-6">
            <h2 className="font-syne font-semibold text-xl mb-6">3. Review & Pay Securely</h2>
            
            <div className="bg-card border border-border/60 rounded-xl p-6">
                <div className="flex gap-4 items-start mb-6">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex flex-shrink-0 items-center justify-center">
                        <Building2 className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                        <h3 className="font-syne font-bold text-lg text-text">{details.title || 'Untitled Project'}</h3>
                        <p className="text-sm text-muted">{details.city} • <span className="capitalize">{details.type}</span></p>
                    </div>
                </div>

                <div className="space-y-3 pt-6 border-t border-border/40 mb-6">
                    <div className="flex justify-between text-sm">
                        <span className="text-muted">Total Milestones</span>
                        <span className="text-text font-medium">{milestones.length} stages</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-muted">Total Project Value</span>
                        <span className="text-text font-medium font-mono">₹{totalAmount.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-muted">HAQ Escrow Fee (2.5%)</span>
                        <span className="text-text font-medium font-mono">₹{haqFee.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="pt-3 border-t border-border/40 flex justify-between">
                        <span className="text-text font-medium font-syne">Total Transfer Amount</span>
                        <span className="text-primary font-bold text-xl font-mono">₹{totalPayable.toLocaleString('en-IN')}</span>
                    </div>
                </div>

                <div className="bg-primary/5 border border-primary/10 rounded-lg p-4 text-xs text-muted leading-relaxed">
                  By clicking &quot;Pay &amp; Deposit&quot;, you are securely transferring ₹{totalPayable.toLocaleString('en-IN')} into the HAQ nodal escrow account powered by Razorpay. Funds will not be disbursed to any contractor until you explicitly approve their milestone proofs.
                </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Buttons footer */}
      <div className="mt-12 flex justify-between border-t border-border/50 pt-6 relative z-10 w-full">
        {step > 1 ? (
            <button onClick={prevStep} className="px-6 py-3 border border-border/60 text-muted hover:text-text rounded-xl font-medium transition-colors cursor-pointer">
                Back
            </button>
        ) : <div />}
        
        {step < 3 ? (
            <button onClick={nextStep} className="px-6 py-3 bg-text text-bg hover:bg-muted font-bold rounded-xl transition-colors flex items-center gap-2 ml-auto cursor-pointer">
                Continue <ChevronRight className="w-4 h-4" />
            </button>
        ) : (
            <button 
                onClick={submitProject} 
                disabled={loading}
                className="px-8 py-3 bg-primary hover:bg-primary-dark text-bg font-bold rounded-xl outline-primary transition-all flex items-center gap-2 shadow-[0_4px_15px_rgba(245,166,35,0.3)] shadow-primary/20 hover:shadow-primary/40 disabled:opacity-50 ml-auto cursor-pointer"
            >
                {loading ? <div className="w-5 h-5 border-2 border-bg border-t-transparent rounded-full animate-spin" /> : 'Pay & Deposit in Escrow'}
            </button>
        )}
      </div>

    </div>
  )
}
