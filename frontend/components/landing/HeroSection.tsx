'use client'

import { useRef, useEffect, useState } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { CheckCircle2, ShieldCheck, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { defaultLandingStats, fetchLandingStats } from '@/lib/landingStats'

export default function HeroSection() {
  const sectionRef = useRef<HTMLDivElement>(null)
  const ctaCopyRef = useRef<HTMLParagraphElement>(null)
  const builderCtaRef = useRef<HTMLAnchorElement>(null)
  const contractorCtaRef = useRef<HTMLAnchorElement>(null)
  const [disputesResolved, setDisputesResolved] = useState(defaultLandingStats.disputes_resolved)

  useEffect(() => {
    const controller = new AbortController()

    fetchLandingStats(controller.signal).then((data) => {
      setDisputesResolved(data.disputes_resolved)
    })

    return () => controller.abort()
  }, [])
  
  useGSAP(() => {
    const words = sectionRef.current?.querySelectorAll('.hero-word') ?? []
    const ctaTargets = [ctaCopyRef.current, builderCtaRef.current, contractorCtaRef.current].filter(Boolean) as HTMLElement[]
    const particles: HTMLDivElement[] = []

    // Reset any stale inline styles before replaying animations.
    if (ctaTargets.length) {
      gsap.set(ctaTargets, { clearProps: 'opacity,visibility,transform' })
    }

    // Word-by-word animation
    gsap.from(words, {
      y: 80,
      opacity: 0,
      duration: 0.7,
      stagger: 0.1,
      ease: 'power4.out',
      delay: 0.5,
      clearProps: 'opacity,transform',
    })

    // Badge slide in
    gsap.from('.hero-badge', {
      x: -50,
      opacity: 0,
      duration: 0.8,
      ease: 'back.out(1.7)',
      delay: 0.2,
      clearProps: 'opacity,transform',
    })

    // CTA animation scoped to refs to avoid stuck hidden states.
    if (ctaTargets.length) {
      gsap.fromTo(
        ctaTargets,
        {
          y: 24,
          autoAlpha: 0,
        },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.6,
          stagger: 0.15,
          ease: 'power3.out',
          delay: 1.0,
          clearProps: 'opacity,visibility,transform',
        }
      )
    }

    // Micro-stats fade in
    gsap.from('.hero-stat', {
      opacity: 0,
      y: 20,
      duration: 0.5,
      stagger: 0.1,
      ease: 'power2.out',
      delay: 1.5,
      clearProps: 'opacity,transform',
    })

    // Floating Escrow Card Animation
    gsap.from('.hero-card', {
      x: window.innerWidth < 768 ? 28 : 100,
      opacity: 0,
      duration: 1,
      ease: 'power3.out',
      delay: 0.8,
      clearProps: 'opacity,transform',
    })

    gsap.to('.hero-card', {
      y: -15,
      rotation: 1,
      duration: 3,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
      delay: 1.8
    })

    // Animate "SECURED" pulse
    gsap.to('.pulse-dot', {
      opacity: 0.3,
      scale: 1.5,
      duration: 1,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut'
    })

    // Background particles
    for (let i = 0; i < 20; i++) {
      const particle = document.createElement('div')
      particle.className = 'absolute rounded-full bg-primary/20 pointer-events-none'
      const size = Math.random() * 6 + 2
      particle.style.width = `${size}px`
      particle.style.height = `${size}px`
      particle.style.left = `${Math.random() * 100}%`
      particle.style.top = `${Math.random() * 100}%`
      sectionRef.current?.appendChild(particle)
      particles.push(particle)

      gsap.to(particle, {
        y: `+=${Math.random() * 100 - 50}`,
        x: `+=${Math.random() * 100 - 50}`,
        opacity: Math.random() * 0.5,
        duration: Math.random() * 5 + 3,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: Math.random() * 2,
      })
    }

    return () => {
      if (ctaTargets.length) {
        gsap.set(ctaTargets, { clearProps: 'opacity,visibility,transform' })
      }
      particles.forEach((particle) => particle.remove())
    }

  }, { scope: sectionRef })

  return (
    <section ref={sectionRef} className="relative min-h-[100svh] lg:min-h-screen pt-28 md:pt-32 pb-16 md:pb-20 overflow-hidden flex items-start lg:items-center">
      <div className="absolute inset-0 bg-gradient-to-br from-bg via-surface to-bg z-0" />
      
      <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center relative z-10 w-full">
        
        {/* Left Content (60%) */}
        <div className="col-span-1 lg:col-span-7 flex flex-col items-start">
          <div className="hero-badge flex items-center gap-2 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-primary text-sm font-medium mb-8">
            <ShieldCheck className="w-4 h-4" />
            India&apos;s First Construction Escrow Platform
          </div>

          <h1 className="font-syne font-bold text-5xl md:text-7xl leading-[1.1] tracking-tight mb-6 overflow-hidden">
            <div className="flex flex-wrap gap-x-4">
              <span className="hero-word block">Work</span>
              <span className="hero-word block">Done.</span>
            </div>
            <div className="flex flex-wrap gap-x-4 text-primary">
              <span className="hero-word block">Payment</span>
              <span className="hero-word block">Secured.</span>
            </div>
          </h1>

          <p ref={ctaCopyRef} className="text-xl text-muted font-sans max-w-2xl mb-10 leading-relaxed font-light">
            DROITS holds your project funds in escrow — builders get trusted contractors, contractors get guaranteed payments. <span className="text-text font-medium">No more disputes. No more delays.</span>
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-4 mb-16 w-full sm:w-auto">
            <Link ref={builderCtaRef} href="/sign-up?role=builder" className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-primary hover:bg-primary-dark text-bg rounded-xl font-semibold text-lg transition-all shadow-lg shadow-primary/20 hover:shadow-primary/40 group">
              I&apos;m a Builder 
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link ref={contractorCtaRef} href="/sign-up?role=contractor" className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 border border-border hover:border-text text-text rounded-xl font-semibold text-lg transition-all hover:bg-surface">
              I&apos;m a Contractor
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 pt-8 border-t border-border/50 w-full">
            <div className="hero-stat flex flex-col">
              <span className="text-2xl font-bold text-text flex items-center">
                <span>{disputesResolved.toLocaleString('en-IN')}</span>
              </span>
              <span className="text-sm text-muted">Disputes Resolved</span>
            </div>
            <div className="hero-stat flex items-center gap-2 text-sm text-muted">
              <CheckCircle2 className="w-5 h-5 text-green" />
              100% payment guarantee
            </div>
            <div className="hero-stat flex items-center gap-2 text-sm text-muted">
              <ShieldCheck className="w-5 h-5 text-primary" />
              Aadhaar verified contractors
            </div>
          </div>
        </div>

        {/* Right Content (40%) */}
        <div className="col-span-1 lg:col-span-5 relative mt-10 lg:mt-0">
          <div className="hero-card relative w-full max-w-md mx-auto min-h-[30rem] sm:min-h-[34rem] md:min-h-0 md:aspect-[4/5] bg-card rounded-[2rem] border border-border/80 shadow-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 sm:gap-6 overflow-visible md:overflow-hidden backdrop-blur-md">
            
            {/* Ambient glow behind card */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-primary/5 rounded-full blur-3xl -z-10" />
            
            <div className="space-y-5 sm:space-y-6 z-10">
              <div className="flex justify-between items-start border-b border-border/50 pb-4">
                <div>
                  <p className="text-xs text-muted font-medium mb-1 uppercase tracking-wider">Active Escrow</p>
                  <h3 className="font-syne font-semibold text-lg text-text">Sharma Residence, Pune</h3>
                </div>
                <div className="flex items-center gap-2 bg-green/10 text-green px-2.5 py-1 rounded-full text-xs font-bold font-mono">
                  <div className="w-1.5 h-1.5 rounded-full bg-green relative">
                    <div className="pulse-dot absolute inset-0 rounded-full bg-green scale-150" />
                  </div>
                  SECURED
                </div>
              </div>

              <div>
                <p className="text-sm text-muted mb-2">Total Project Value</p>
                <p className="font-mono text-3xl sm:text-4xl font-light text-text shadow-sm text-shadow-sm flex items-center">
                  <span className="text-text/50 mr-1 text-2xl sm:text-3xl">₹</span>24,50,000
                </p>
              </div>

              <div className="bg-surface rounded-xl p-4 border border-border/50 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-muted">Milestone 2/5</span>
                  <span className="text-text font-medium">Foundation Complete</span>
                </div>
                <div className="h-2 w-full bg-bg rounded-full overflow-hidden">
                  <div className="h-full bg-green w-2/5 rounded-full" />
                </div>
                <div className="flex justify-between items-end pt-2">
                  <span className="text-xs text-muted flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-green" /> Verified
                  </span>
                  <div className="text-right">
                    <span className="text-xs text-muted block mb-0.5">Next Release</span>
                    <span className="text-lg font-mono text-primary font-medium border-b border-primary/30 inline-block pb-0.5 leading-none">
                      ₹4,90,000
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 sm:mt-6 md:mt-8 z-10 w-full animate-pulse-slow">
              <button className="w-full bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 py-3 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                Release Payment →
              </button>
            </div>
            
          </div>
        </div>

      </div>
    </section>
  )
}
