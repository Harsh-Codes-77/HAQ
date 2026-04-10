'use client'

import { useMemo, useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { Star } from 'lucide-react'

const testimonials = [
  { text: "DROITS saved me ₹8 lakh. The builder released payment in one day.", author: "Ramesh Contractor", location: "Pune", role: "Contractor", rating: 5 },
  { text: "Verified contractors only feature is a lifesaver. No more dealing with fraud.", author: "Amit Sharma", location: "Delhi", role: "Builder", rating: 4.8 },
  { text: "Money is safe in escrow. Funds arrived in my account right after the foundation was completed.", author: "Sunil Verma", location: "Mumbai", role: "Contractor", rating: 4.9 },
  { text: "The milestone approval process is transparent. We have absolute digital proof and no arguments.", author: "Rishabh Associates", location: "Bangalore", role: "Builder", rating: 4.7 },
  { text: "Dispute resolution took exactly 4 days. Unbelievable for the Indian market.", author: "Nikhil T.", location: "Hyderabad", role: "Builder", rating: 4.8 },
  { text: "Before my money used to get stuck, now there is no tension about advances.", author: "Mohammad Irfan", location: "Lucknow", role: "Contractor", rating: 4.9 },
]

const renderStars = (rating: number) => {
  const rounded = Math.round(Math.max(0, Math.min(5, rating)))

  return (
    <div className="flex gap-1" aria-label={`Rated ${rating.toFixed(1)} out of 5`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className={`h-4 w-4 ${index < rounded ? 'fill-primary text-primary' : 'text-primary/35'}`}
        />
      ))}
    </div>
  )
}

export default function TestimonialsSection() {
  const containerRef = useRef<HTMLDivElement>(null)
  const averageRating = useMemo(() => {
    const total = testimonials.reduce((sum, item) => sum + item.rating, 0)
    return testimonials.length ? total / testimonials.length : 0
  }, [])

  useGSAP(() => {
    const row = containerRef.current?.querySelector('.marquee-row') as HTMLDivElement | null
    if (!row) return

    gsap.fromTo(row,
      { x: 0 },
      {
        x: () => -(row.scrollWidth / 2),
        duration: 42,
        ease: 'none',
        repeat: -1,
        repeatRefresh: true,
      },
    )
  }, { scope: containerRef })

  const TestimonialCard = ({ item }: { item: typeof testimonials[number] }) => (
    <div className="w-[360px] md:w-[430px] shrink-0 bg-surface border border-border rounded-2xl p-6 mr-6 hover:border-primary/25 transition-all duration-200">
      <div className="mb-4 flex items-center justify-between gap-2">
        {renderStars(item.rating)}
        <span className="text-xs font-semibold text-muted">{item.rating.toFixed(1)}/5</span>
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
        <div className="flex flex-wrap items-center justify-center gap-3 md:justify-start">
          <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-surface px-3 py-1.5 text-sm">
            {renderStars(averageRating)}
            <span className="font-semibold text-text">{averageRating.toFixed(1)}/5</span>
          </div>
          <div className="inline-flex items-center rounded-full border border-border/70 bg-surface px-3 py-1.5 text-sm text-muted">
            {testimonials.length}+ Verified Reviews
          </div>
        </div>
      </div>

      <div className="relative w-full flex">
        <div className="marquee-row flex w-fit flex-nowrap shrink-0 pr-6 will-change-transform">
          {testimonials.map((item, idx) => <TestimonialCard key={idx} item={item} />)}
          {testimonials.map((item, idx) => <TestimonialCard key={`dup-${idx}`} item={item} />)}
        </div>
      </div>
      <div className="absolute left-0 top-0 bottom-0 w-20 bg-gradient-to-r from-bg to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-bg to-transparent z-10 pointer-events-none" />
    </section>
  )
}
