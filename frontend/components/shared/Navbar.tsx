'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { gsap, useGSAP } from '@/lib/gsap'
import { Scale } from 'lucide-react'
import { useUser } from '@clerk/nextjs'

export default function Navbar() {
  const navRef = useRef<HTMLElement>(null)
  const itemsRef = useRef<HTMLDivElement>(null)
  const { isSignedIn } = useUser()

  useGSAP(() => {
    // Entrance animation
    if (itemsRef.current) {
      gsap.from(itemsRef.current.children, {
        y: -30,
        opacity: 0,
        duration: 0.6,
        stagger: 0.08,
        ease: 'power3.out',
        delay: 0.2
      })
    }

    // Scroll animation for backdrop
    const handleScroll = () => {
      if (window.scrollY > 80) {
        gsap.to(navRef.current, {
          backgroundColor: 'rgba(10,10,10,0.85)',
          backdropFilter: 'blur(12px)',
          borderBottomColor: 'rgba(42,42,42,1)',
          duration: 0.3
        })
      } else {
        gsap.to(navRef.current, {
          backgroundColor: 'rgba(10,10,10,0)',
          backdropFilter: 'blur(0px)',
          borderBottomColor: 'rgba(42,42,42,0)',
          duration: 0.3
        })
      }
    }

    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, { scope: navRef })

  return (
    <nav 
      ref={navRef}
      className="fixed top-0 left-0 right-0 z-50 transition-colors border-b border-transparent"
    >
      <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
        <div ref={itemsRef} className="flex items-center gap-12 w-full">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 group">
            <Scale className="w-6 h-6 text-primary group-hover:scale-110 transition-transform" />
            <span className="font-syne font-bold text-2xl text-primary tracking-tight">HAQ</span>
          </Link>

          {/* Links */}
          <div className="hidden md:flex items-center gap-8 text-sm font-medium text-muted">
            <Link href="#how-it-works" className="hover:text-text transition-colors">How It Works</Link>
            <Link href="#for-builders" className="hover:text-text transition-colors">For Builders</Link>
            <Link href="#for-contractors" className="hover:text-text transition-colors">For Contractors</Link>
            <Link href="#pricing" className="hover:text-text transition-colors">Pricing</Link>
          </div>

          {/* CTAs */}
          <div className="hidden md:flex items-center gap-4 ml-auto">
            {!isSignedIn ? (
              <>
                <Link 
                  href="/sign-in" 
                  className="px-5 py-2.5 text-sm font-medium text-text border border-transparent hover:border-border rounded-xl transition-all"
                >
                  Sign In
                </Link>
                <Link 
                  href="/sign-up" 
                  className="px-5 py-2.5 text-sm font-medium bg-primary hover:bg-primary-dark text-bg rounded-xl transition-colors shadow-[0_0_15px_rgba(245,166,35,0.3)] hover:shadow-[0_0_20px_rgba(245,166,35,0.5)]"
                >
                  Get Started
                </Link>
              </>
            ) : (
                <Link 
                  href="/onboarding" 
                  className="px-5 py-2.5 text-sm font-medium bg-primary hover:bg-primary-dark text-bg rounded-xl transition-colors shadow-[0_0_15px_rgba(245,166,35,0.3)] hover:shadow-[0_0_20px_rgba(245,166,35,0.5)]"
                >
                  Dashboard
                </Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
