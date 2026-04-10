'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { gsap, useGSAP } from '@/lib/gsap'
import { Menu, X, Sun, Moon } from 'lucide-react'
import { useUser } from '@clerk/nextjs'
import BrandLogo from '@/components/shared/BrandLogo'

const getThemeSnapshot = (): 'light' | 'dark' => {
  if (typeof window === 'undefined') return 'dark'

  const storedTheme = localStorage.getItem('haq-theme')
  if (storedTheme === 'dark' || storedTheme === 'light') return storedTheme

  return document.documentElement.classList.contains('light') ? 'light' : 'dark'
}

const getServerThemeSnapshot = (): 'light' | 'dark' => 'dark'

const subscribeTheme = (onStoreChange: () => void) => {
  if (typeof window === 'undefined') return () => {}

  const handleChange = () => onStoreChange()
  window.addEventListener('storage', handleChange)
  window.addEventListener('haq-theme-change', handleChange)

  return () => {
    window.removeEventListener('storage', handleChange)
    window.removeEventListener('haq-theme-change', handleChange)
  }
}

export default function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot)
  const navRef = useRef<HTMLElement>(null)
  const logoRef = useRef<HTMLAnchorElement>(null)
  const linksRef = useRef<HTMLDivElement>(null)
  const ctaRef = useRef<HTMLDivElement>(null)
  const { isSignedIn } = useUser()

  const toggleTheme = () => {
    const nextTheme = getThemeSnapshot() === 'dark' ? 'light' : 'dark'
    const root = document.documentElement
    root.classList.toggle('light', nextTheme === 'light')
    root.style.colorScheme = nextTheme
    localStorage.setItem('haq-theme', nextTheme)
    window.dispatchEvent(new Event('haq-theme-change'))
  }

  useGSAP(() => {
    // Keep brand mark stable and only animate secondary nav groups.
    if (logoRef.current) {
      gsap.set(logoRef.current, { clearProps: 'opacity,visibility,transform' })
    }

    const entranceTargets = [linksRef.current, ctaRef.current].filter(Boolean) as HTMLElement[]
    if (entranceTargets.length) {
      gsap.set(entranceTargets, { clearProps: 'opacity,visibility,transform' })
      gsap.fromTo(
        entranceTargets,
        {
          y: -20,
          autoAlpha: 0,
        },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.55,
          stagger: 0.08,
          ease: 'power3.out',
          delay: 0.12,
          clearProps: 'opacity,visibility,transform',
        }
      )
    }

    // Scroll animation for backdrop
    const handleScroll = () => {
      const isLightTheme = getThemeSnapshot() === 'light'

      if (window.scrollY > 0) {
        gsap.to(navRef.current, {
            backgroundColor: isLightTheme ? 'rgba(255,255,255,1)' : 'rgba(11,15,20,1)',
            backdropFilter: isLightTheme ? 'blur(12px)' : 'blur(0px)',
            borderBottomColor: isLightTheme ? 'rgba(226,232,240,1)' : 'rgba(255,255,255,0.06)',
          '--text': isLightTheme ? '#0F172A' : '',
          '--muted': isLightTheme ? '#475569' : '',
          '--border': isLightTheme ? 'rgba(15,23,42,0.12)' : '',
          duration: 0.3
        })
      } else {
        gsap.to(navRef.current, {
          backgroundColor: 'rgba(255,255,255,0)',
          backdropFilter: 'blur(0px)',
          borderBottomColor: 'rgba(226,232,240,0)',
          '--text': '',
          '--muted': '',
          '--border': '',
          duration: 0.3
        })
      }
    }

    handleScroll()
    window.addEventListener('scroll', handleScroll)
    window.addEventListener('haq-theme-change', handleScroll)
    window.addEventListener('storage', handleScroll)

    return () => {
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('haq-theme-change', handleScroll)
      window.removeEventListener('storage', handleScroll)
      if (logoRef.current) {
        gsap.set(logoRef.current, { clearProps: 'opacity,visibility,transform' })
      }
      if (linksRef.current) {
        gsap.set(linksRef.current, { clearProps: 'opacity,visibility,transform' })
      }
      if (ctaRef.current) {
        gsap.set(ctaRef.current, { clearProps: 'opacity,visibility,transform' })
      }
    }
  }, { scope: navRef })

  return (
    <nav 
      ref={navRef}
      className="fixed inset-x-0 top-0 w-full z-[60] transition-colors border-b border-transparent"
    >
      <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
        <div className="flex items-center gap-12 w-full">
          {/* Logo */}
          <Link ref={logoRef} href="/landing" className="flex items-center gap-2 group">
            <BrandLogo
              text="DROITS"
              iconClassName="w-6 h-6 transition-transform group-hover:scale-110"
              textClassName="text-2xl"
            />
          </Link>

          {/* Links */}
          <div ref={linksRef} className="hidden md:flex items-center gap-8 text-sm font-medium text-muted">
            <Link href="#how-it-works" className="hover:text-text transition-colors">How It Works</Link>
            <Link href="#for-builders" className="hover:text-text transition-colors">For Builders</Link>
            <Link href="#for-contractors" className="hover:text-text transition-colors">For Contractors</Link>
            <Link href="#pricing" className="hover:text-text transition-colors">Pricing</Link>
          </div>

          {/* CTAs */}
          <div ref={ctaRef} className="hidden md:flex items-center gap-4 ml-auto">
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
          <Link href="#how-it-works" className="hover:text-primary transition-colors py-4 border-b border-border/50 w-full text-center">How It Works</Link>
          <Link href="#for-builders" className="hover:text-primary transition-colors py-4 border-b border-border/50 w-full text-center">For Builders</Link>
          <Link href="#for-contractors" className="hover:text-primary transition-colors py-4 border-b border-border/50 w-full text-center">For Contractors</Link>
          <Link href="#pricing" className="hover:text-primary transition-colors py-4 border-b border-border/50 w-full text-center">Pricing</Link>
        </div>

        <div className="flex flex-col items-center gap-4 w-full px-12 mt-4 pb-12">
          {!isSignedIn ? (
            <>
              <Link 
                href="/sign-in" 
                className="w-full text-center px-5 py-3.5 text-base font-medium text-text border border-border hover:border-primary rounded-xl transition-all"
              >
                Sign In
              </Link>
              <Link 
                href="/sign-up" 
                className="w-full text-center px-5 py-3.5 text-base font-medium bg-primary hover:bg-primary-dark text-bg rounded-xl transition-colors shadow-[0_0_15px_rgba(245,166,35,0.3)]"
              >
                Get Started
              </Link>
            </>
          ) : (
            <Link 
              href="/onboarding" 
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
