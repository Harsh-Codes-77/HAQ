'use client'

import { useRef, useState } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { CheckCircle2, FileText, Hammer, IndianRupee, Search, Send, ShieldCheck, Star, UserRoundCheck, Wallet } from 'lucide-react'
const tabs = ['For Builders', 'For Contractors']

const builderSteps = [
  { icon: FileText, title: 'Post Your Project', description: 'Define milestones, timeline, and budget requirements securely.' },
  { icon: ShieldCheck, title: 'Choose Verified Contractor', description: 'Browse rated, KYC-verified contractors with proven track records.' },
  { icon: Wallet, title: 'Fund Escrow', description: 'Deposit project amount securely via Razorpay into locked escrow.' },
  { icon: CheckCircle2, title: 'Approve Milestones', description: 'Review photo/video proofs and approve payments with one click.' },
  { icon: Star, title: 'Project Complete', description: 'Rate the contractor and close the successful project out.' }
]

const contractorSteps = [
  { icon: UserRoundCheck, title: 'Register & Verify', description: 'Complete fast Aadhaar + GST KYC verification to get started.' },
  { icon: Search, title: 'Browse Projects', description: 'Find high-value projects matching your specific expertise.' },
  { icon: Send, title: 'Submit Proposal', description: 'Send comprehensive bids with timeline and detailed approach.' },
  { icon: Hammer, title: 'Do The Work', description: 'Complete agreed milestones and upload verifiable visual proofs.' },
  { icon: IndianRupee, title: 'Get Paid Instantly', description: 'Money hits your registered account same day upon approval.' }
]

export default function HowItWorksSection() {
  const containerRef = useRef<HTMLElement>(null)
  const flowLineRef = useRef<HTMLDivElement>(null)
  const [activeTab, setActiveTab] = useState(0)

  useGSAP(() => {
    if (!flowLineRef.current || !containerRef.current) return

    gsap.fromTo(flowLineRef.current,
      { scaleY: 0 },
      {
        scaleY: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 60%',
          end: 'bottom 40%',
          scrub: 1,
          invalidateOnRefresh: true,
        },
      },
    )
  }, { scope: containerRef })

  useGSAP(() => {
    const cards = gsap.utils.toArray<HTMLElement>('.step-card')

    if (!cards.length || !containerRef.current) return

    gsap.fromTo(cards,
      { x: 24, autoAlpha: 0 },
      {
        x: 0,
        autoAlpha: 1,
        duration: 0.35,
        stagger: 0.08,
        ease: 'power2.out',
        clearProps: 'transform,opacity,visibility',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 75%',
        },
      },
    )
  }, { scope: containerRef, dependencies: [activeTab], revertOnUpdate: true })

  const steps = activeTab === 0 ? builderSteps : contractorSteps

  return (
    <section id="how-it-works" ref={containerRef} className="py-24 relative border-t border-border/70">
      <div className="max-w-4xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="font-syne font-bold text-4xl md:text-5xl mb-4">Simple. Transparent. DROITS se.</h2>
          <p className="text-muted text-[15px]">How the platform bridges trust between parties seamlessly.</p>
        </div>

        {/* Tabs */}
        <div className="flex justify-center mb-16">
          <div className="bg-surface p-1 rounded-xl inline-flex border border-border">
            {tabs.map((tab, idx) => (
              <button
                key={tab}
                onClick={() => setActiveTab(idx)}
                className={`px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  activeTab === idx 
                    ? 'bg-primary text-bg' 
                    : 'text-muted hover:text-text hover:bg-card/50'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Steps List */}
        <div className="relative">
          {/* Vertical Connecting Line */}
          <div className="absolute left-6 md:left-1/2 top-0 bottom-0 w-0.5 bg-border rounded-full overflow-hidden -translate-x-1/2">
            <div ref={flowLineRef} className="flow-line w-full h-full bg-primary origin-top" />
          </div>

          <div className="space-y-12">
            {steps.map((step, idx) => {
              const StepIcon = step.icon

              return (
                <div key={idx} className={`step-card relative flex items-center md:justify-between w-full group ${idx % 2 === 0 ? 'md:flex-row-reverse' : ''}`}>

                  {/* Node icon */}
                  <div className="absolute left-6 md:left-1/2 w-12 h-12 rounded-full border-2 border-primary/40 bg-card/95 shadow-[0_0_0_4px_rgba(11,15,20,0.9)] flex items-center justify-center -translate-x-1/2 z-10 group-hover:border-primary transition-colors">
                    <div className="absolute inset-1 rounded-full bg-primary/10" />
                    <StepIcon className="relative w-5 h-5 text-primary" strokeWidth={2.25} />
                  </div>

                  {/* Content Card */}
                  <div className="w-full max-w-[calc(100%-3.5rem)] md:max-w-none md:w-[45%] bg-card border border-border/80 hover:border-primary/40 transition-all duration-200 rounded-2xl p-6 ml-14 md:ml-0 group-hover:-translate-y-0.5">
                    <div className="text-primary text-sm font-bold mb-2 tracking-wide font-mono">STEP 0{idx + 1}</div>
                    <h3 className="text-xl font-syne font-semibold mb-2">{step.title}</h3>
                    <p className="text-muted text-sm leading-relaxed">{step.description}</p>
                  </div>

                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
