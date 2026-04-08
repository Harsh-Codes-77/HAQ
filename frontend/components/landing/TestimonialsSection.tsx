'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { Star } from 'lucide-react'

const testimonials = [
  { text: "DROITS saved me ₹8 lakh. The builder released payment in one day.", author: "Ramesh Contractor", location: "Pune", role: "Contractor" },
  { text: "Verified contractors only feature is a lifesaver. No more dealing with fraud.", author: "Amit Sharma", location: "Delhi", role: "Builder" },
  { text: "Money is safe in escrow. Funds arrived in my account right after the foundation was completed.", author: "Sunil Verma", location: "Mumbai", role: "Contractor" },
  { text: "The milestone approval process is transparent. We have absolute digital proof and no arguments.", author: "Rishabh Associates", location: "Bangalore", role: "Builder" },
  { text: "Dispute resolution took exactly 4 days. Unbelievable for the Indian market.", author: "Nikhil T.", location: "Hyderabad", role: "Builder" },
  { text: "Before my money used to get stuck, now there is no tension about advances.", author: "Mohammad Irfan", location: "Lucknow", role: "Contractor" },
]

export default function TestimonialsSection() {
  const containerRef = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    gsap.to('.marquee-row', {
      xPercent: -50,
      duration: 42,
      ease: 'none',
      repeat: -1,
    })
  }, { scope: containerRef })

  const TestimonialCard = ({ item }: { item: typeof testimonials[0] }) => (
    <div className="w-[360px] md:w-[430px] shrink-0 bg-surface border border-border rounded-2xl p-6 mr-6 hover:border-primary/25 transition-all duration-200">
      <div className="flex gap-1 mb-4">
        {[...Array(5)].map((_, i) => (
          <Star key={i} className="w-4 h-4 fill-primary text-primary" />
        ))}
      </div>
      <p className="text-text font-medium text-[16px] leading-relaxed mb-6">&ldquo;{item.text}&rdquo;</p>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-card border border-border flex items-center justify-center font-bold text-muted">
            {item.author.charAt(0)}
        </div>
        <div>
          <p className="text-sm text-text font-semibold">{item.author}</p>
          <p className="text-xs text-muted">{item.role} • {item.location}</p>
        </div>
      </div>
    </div>
  )

  return (
    <section ref={containerRef} className="py-24 bg-bg overflow-hidden relative border-t border-border/60">
      <div className="max-w-7xl mx-auto px-6 mb-12 text-center md:text-left">
        <h2 className="font-syne font-bold text-4xl md:text-5xl mb-4 text-text">Trusted by India&apos;s builders and contractors.</h2>
      </div>

      <div className="relative w-full flex">
        <div className="marquee-row flex w-fit flex-nowrap shrink-0 pr-6">
          {testimonials.map((item, idx) => <TestimonialCard key={idx} item={item} />)}
          {testimonials.map((item, idx) => <TestimonialCard key={`dup-${idx}`} item={item} />)}
        </div>
      </div>
      <div className="absolute left-0 top-0 bottom-0 w-20 bg-gradient-to-r from-bg to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-bg to-transparent z-10 pointer-events-none" />
    </section>
  )
}
