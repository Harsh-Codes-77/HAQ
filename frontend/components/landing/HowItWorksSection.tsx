'use client'

import { useRef, useState } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
const tabs = ['For Builders', 'For Contractors']

const builderSteps = [
  { icon: '🏗️', title: 'Post Your Project', description: 'Define milestones, timeline, and budget requirements securely.' },
  { icon: '🔍', title: 'Choose Verified Contractor', description: 'Browse rated, KYC-verified contractors with proven track records.' },
  { icon: '💰', title: 'Fund Escrow', description: 'Deposit project amount securely via Razorpay into locked escrow.' },
  { icon: '✅', title: 'Approve Milestones', description: 'Review photo/video proofs and approve payments with one click.' },
  { icon: '🚀', title: 'Project Complete', description: 'Rate the contractor and close the successful project out.' }
]

const contractorSteps = [
  { icon: '📋', title: 'Register & Verify', description: 'Complete fast Aadhaar + GST KYC verification to get started.' },
  { icon: '🔎', title: 'Browse Projects', description: 'Find high-value projects matching your specific expertise.' },
  { icon: '📩', title: 'Submit Proposal', description: 'Send comprehensive bids with timeline and detailed approach.' },
  { icon: '🏗️', title: 'Do The Work', description: 'Complete agreed milestones and upload verifiable visual proofs.' },
  { icon: '₹', title: 'Get Paid Instantly', description: 'Money hits your registered account same day upon approval.' }
]

export default function HowItWorksSection() {
  const containerRef = useRef<HTMLElement>(null)
  const [activeTab, setActiveTab] = useState(0)

  useGSAP(() => {
    // Flow Line Animation
    gsap.from('.flow-line', {
      scrollTrigger: {
        trigger: containerRef.current,
        start: 'top 60%',
        end: 'bottom 40%',
        scrub: 1
      },
      height: 0,
      ease: 'none'
    })

    // Step cards stagger
    gsap.from('.step-card', {
      scrollTrigger: {
        trigger: containerRef.current,
        start: 'top 75%',
      },
      x: 50,
      opacity: 0,
      duration: 0.6,
      stagger: 0.15,
      ease: 'back.out(1.2)'
    })
  }, { scope: containerRef, dependencies: [activeTab] })

  const steps = activeTab === 0 ? builderSteps : contractorSteps

  return (
    <section id="how-it-works" ref={containerRef} className="py-24 relative">
      <div className="max-w-4xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="font-syne font-bold text-4xl md:text-5xl mb-4">Simple. Transparent. Haq se.</h2>
          <p className="text-muted text-lg">How the platform bridges trust between parties seamlessly.</p>
        </div>

        {/* Tabs */}
        <div className="flex justify-center mb-16">
          <div className="bg-surface p-1 rounded-xl inline-flex border border-border/50">
            {tabs.map((tab, idx) => (
              <button
                key={tab}
                onClick={() => setActiveTab(idx)}
                className={`px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  activeTab === idx 
                    ? 'bg-primary text-bg shadow-md' 
                    : 'text-muted hover:text-text hover:bg-card/50'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Steps List */}
        <div className="relative pl-8 md:pl-0">
          {/* Vertical Connecting Line */}
          <div className="absolute left-[15px] md:left-1/2 top-0 bottom-0 w-0.5 bg-border rounded-full overflow-hidden translate-x-px md:-translate-x-px">
            <div className="flow-line w-full bg-primary origin-top" style={{ height: '100%' }} />
          </div>

          <div className="space-y-12">
            {steps.map((step, idx) => (
              <div key={idx} className={`step-card relative flex items-center md:justify-between w-full group ${idx % 2 === 0 ? 'md:flex-row-reverse' : ''}`}>
                
                {/* Node icon */}
                <div className="absolute left-[-37px] md:left-1/2 w-12 h-12 rounded-full border-4 border-bg bg-surface text-xl flex items-center justify-center -translate-x-1/2 z-10 shadow-lg group-hover:border-primary/30 transition-colors">
                  {step.icon}
                </div>

                {/* Content Card */}
                <div className="w-full md:w-[45%] bg-card border border-border/80 hover:border-primary/50 transition-colors rounded-2xl p-6 shadow-sm ml-6 md:ml-0 group-hover:shadow-[0_4px_20px_rgba(245,166,35,0.05)]">
                  <div className="text-primary text-sm font-bold mb-2 tracking-wide font-mono">STEP 0{idx + 1}</div>
                  <h3 className="text-xl font-syne font-semibold mb-2">{step.title}</h3>
                  <p className="text-muted text-sm leading-relaxed">{step.description}</p>
                </div>

              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
