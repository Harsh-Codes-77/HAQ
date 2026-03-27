'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { gsap, useGSAP } from '@/lib/gsap'
import { Scale, Menu, X, Sun, Moon } from 'lucide-react'
import { useUser } from '@clerk/nextjs'

export default function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>('dark')
  const navRef = useRef<HTMLElement>(null)
  const itemsRef = useRef<HTMLDivElement>(null)
  const { isSignedIn } = useUser()

  useEffect(() => {
    const storedTheme = localStorage.getItem('haq-theme')
    if (storedTheme === 'dark' || storedTheme === 'light') {
      setTheme(storedTheme)
      return
    }

    setTheme(document.documentElement.classList.contains('light') ? 'light' : 'dark')
  }, [])

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    const root = document.documentElement
    root.classList.toggle('light', nextTheme === 'light')
    root.style.colorScheme = nextTheme
    localStorage.setItem('haq-theme', nextTheme)
    setTheme(nextTheme)
  }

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
            <button
              type="button"
              onClick={toggleTheme}
              className="h-10 w-10 rounded-xl border border-border bg-surface hover:bg-card text-muted hover:text-text flex items-center justify-center"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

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

        {/* Mobile Menu Toggle */}
        <div className="md:hidden flex items-center z-50 ml-auto">
          <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="text-text hover:text-primary transition-colors p-2 -mr-2"
            aria-label="Toggle Menu"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      <div 
        className={`md:hidden fixed inset-0 top-[80px] bg-bg/95 backdrop-blur-xl z-40 flex flex-col items-center justify-start pt-12 gap-8 transition-all duration-300 ease-in-out border-t border-border/30 h-[calc(100vh-80px)] overflow-y-auto ${isMobileMenuOpen ? 'opacity-100 visible translate-y-0' : 'opacity-0 invisible -translate-y-4'}`}
      >
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-xl border border-border bg-surface hover:bg-card text-muted hover:text-text px-4 py-2 text-sm font-medium"
        >
          {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
        </button>

        <div className="flex flex-col items-center gap-4 text-lg font-medium text-text w-full px-6">
          <Link href="#how-it-works" onClick={() => setIsMobileMenuOpen(false)} className="hover:text-primary transition-colors py-4 border-b border-border/50 w-full text-center">How It Works</Link>
          <Link href="#for-builders" onClick={() => setIsMobileMenuOpen(false)} className="hover:text-primary transition-colors py-4 border-b border-border/50 w-full text-center">For Builders</Link>
          <Link href="#for-contractors" onClick={() => setIsMobileMenuOpen(false)} className="hover:text-primary transition-colors py-4 border-b border-border/50 w-full text-center">For Contractors</Link>
          <Link href="#pricing" onClick={() => setIsMobileMenuOpen(false)} className="hover:text-primary transition-colors py-4 border-b border-border/50 w-full text-center">Pricing</Link>
        </div>

        <div className="flex flex-col items-center gap-4 w-full px-12 mt-4 pb-12">
          {!isSignedIn ? (
            <>
              <Link 
                href="/sign-in" 
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-full text-center px-5 py-3.5 text-base font-medium text-text border border-border hover:border-primary rounded-xl transition-all"
              >
                Sign In
              </Link>
              <Link 
                href="/sign-up" 
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-full text-center px-5 py-3.5 text-base font-medium bg-primary hover:bg-primary-dark text-bg rounded-xl transition-colors shadow-[0_0_15px_rgba(245,166,35,0.3)]"
              >
                Get Started
              </Link>
            </>
          ) : (
            <Link 
              href="/onboarding" 
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full text-center px-5 py-3.5 text-base font-medium bg-primary hover:bg-primary-dark text-bg rounded-xl transition-colors shadow-[0_0_15px_rgba(245,166,35,0.3)]"
            >
              Dashboard
            </Link>
          )}
        </div>
      </div>
    </nav>
  )
}
