'use client'

import { useRef, useState } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { ChevronDown } from 'lucide-react'

const faqs = [
  { q: "How does DROITS hold my money safely?", a: "DROITS uses Razorpay Escrow to create a nodal account specifically for your project. The funds are physically held by a regulated bank and can only be released when you physically approve a milestone or following a strict dispute resolution." },
  { q: "What happens if a contractor abandons work?", a: "If work is abandoned, you can raise a dispute. Following an investigation showing lack of progress, the remaining escrowed funds allocated to unfinished milestones are refunded completely back to your original payment method." },
  { q: "How are disputes resolved?", a: "Disputes trigger a 7-day arbitration window. Our in-house engineering and legal team reviews the uploaded photo/video proof against the milestone requirements. If requirements aren't met, funds are partially returned or the contractor is mandated to fix the issue." },
  { q: "Is my Aadhaar data safe with DROITS?", a: "Absolutely. We do not store your raw Aadhaar data. We use an RBI-approved KYC vendor to verify the identity and we only store the verification status and a tokenized reference id." },
  { q: "How quickly does the contractor receive payment after approval?", a: "Instantly. Once a builder clicks 'Approve' on a milestone, our automated system triggers an API call that immediately settles the funds into the contractor's registered bank account using IMPS/NEFT." },
  { q: "What is TDS and does DROITS handle it?", a: "Tax Deducted at Source (TDS) under Section 194C of the Income Tax Act applies to construction contracts. DROITS automatically calculates and deducts the correct percentage (1% for individuals, 2% for companies) from the payout and provides a consolidated report." },
  { q: "Can I use DROITS for commercial construction projects?", a: "Yes. DROITS supports residential, commercial, industrial, and major renovation projects. Our platform scales from a ₹5 Lakh home renovation to a ₹50 Crore commercial build." }
]

export default function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(null)
  const containerRef = useRef<HTMLElement>(null)
  const contentRefs = useRef<(HTMLDivElement | null)[]>([])

  const toggleAccordion = (idx: number) => {
    if (openIdx === idx) {
      // Close
      gsap.to(contentRefs.current[idx], { height: 0, opacity: 0, duration: 0.4, ease: 'power2.inOut' })
      setOpenIdx(null)
    } else {
      // Open new, close old
      if (openIdx !== null) {
        gsap.to(contentRefs.current[openIdx], { height: 0, opacity: 0, duration: 0.4, ease: 'power2.inOut' })
      }
      setOpenIdx(idx)
      // We set display to block and height to auto temporarily to measure true height
      const content = contentRefs.current[idx]
      if (content) {
        gsap.set(content, { height: 'auto', display: 'block' })
        const height = content.offsetHeight
        gsap.fromTo(content, 
          { height: 0, opacity: 0 }, 
          { height, opacity: 1, duration: 0.4, ease: 'power2.out' }
        )
      }
    }
  }

  useGSAP(() => {
    gsap.from('.faq-item', {
      scrollTrigger: {
        trigger: containerRef.current,
        start: 'top 80%'
      },
      y: 20,
      opacity: 0,
      duration: 0.5,
      stagger: 0.1,
      ease: 'power2.out'
    })
  }, { scope: containerRef })

  return (
    <section ref={containerRef} className="py-24 bg-bg">
      <div className="max-w-3xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="font-syne font-bold text-4xl md:text-5xl mb-4 text-text">Frequently Asked Questions</h2>
          <p className="text-muted text-lg">Everything you need to know about the product and billing.</p>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, idx) => (
            <div key={idx} className="faq-item group">
              <button 
                onClick={() => toggleAccordion(idx)}
                className="w-full text-left py-6 px-6 bg-surface border border-border/50 hover:border-border rounded-xl flex items-center justify-between transition-colors focus:outline-none"
              >
                <span className="font-syne font-semibold text-lg text-text pr-8">{faq.q}</span>
                <ChevronDown className={`w-5 h-5 text-primary transition-transform duration-300 ${openIdx === idx ? 'rotate-180' : ''}`} />
              </button>
              <div 
                ref={el => { contentRefs.current[idx] = el }}
                className="overflow-hidden h-0 px-6"
              >
                <p className="py-6 text-muted leading-relaxed font-sans">{faq.a}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
