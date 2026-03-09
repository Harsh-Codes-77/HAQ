'use client'

import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { Scale } from 'lucide-react'

// The template wraps every page on navigation, causing
// it to remount and trigger these GSAP enter animations automatically.

export default function Template({ children }: { children: React.ReactNode }) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    // Prevent scrolling while loading
    document.body.style.overflow = 'hidden'

    const tl = gsap.timeline({
      onComplete: () => {
        // Restore scrolling
        document.body.style.overflow = 'unset'
        // Optionally, completely hide the overlay from DOM interaction
        if (overlayRef.current) overlayRef.current.style.display = 'none'
      }
    })

    // Logo pop-in and pulse animation
    tl.from(logoRef.current, {
      scale: 0.5,
      opacity: 0,
      duration: 0.6,
      ease: 'back.out(2)'
    })
    
    // Quick spin to show motion
    tl.to(logoRef.current, {
      rotate: 15,
      yoyo: true,
      repeat: 1,
      duration: 0.2,
      ease: 'power1.inOut'
    })

    // Slide up out of the viewport revealing the page
    tl.to(overlayRef.current, {
      yPercent: -100,
      duration: 0.8,
      ease: 'power4.inOut',
      delay: 0.2
    })

    // Reveal the children components slightly delayed
    tl.from(contentRef.current, {
      y: 40,
      opacity: 0,
      duration: 0.8,
      ease: 'power3.out'
    }, '-=0.6') // Start revealing content as the overlay slides out

  }, { scope: overlayRef }) // scope allows cleaning up on unmount

  return (
    <>
      <div 
        ref={overlayRef} 
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-bg border-b-2 border-primary overflow-hidden"
      >
        <div ref={logoRef} className="flex flex-col items-center gap-4 relative">
          {/* Subtle glow behind logo */}
          <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-full scale-150" />
          
          <Scale className="w-16 h-16 text-primary relative z-10" />
          <span className="font-syne font-black text-4xl text-text tracking-widest relative z-10">HAQ</span>
        </div>
      </div>
      
      <div ref={contentRef} className="opacity-100 min-h-screen">
        {children}
      </div>
    </>
  )
}
