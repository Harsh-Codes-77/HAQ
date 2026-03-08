'use client'

import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { Building2, HardHat } from 'lucide-react'

export default function OnboardingPage() {
  const { user, isLoaded } = useUser()
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isLoaded) {
      if (!user) {
        router.push('/sign-in')
      } else {
        const role = (user.publicMetadata?.role as string) || (user.unsafeMetadata?.role as string)
        if (role) {
          router.push(`/${role}`)
        }
      }
    }
  }, [isLoaded, user, router])

  if (!isLoaded || !user) return <div className="min-h-screen bg-bg flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
  
  // If already onboarded, render nothing while redirecting
  if (user.publicMetadata?.role || user.unsafeMetadata?.role) {
    return <div className="min-h-screen bg-bg flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
  }

  const selectRole = async (role: 'builder' | 'contractor') => {
    setLoading(true)
    try {
      // TEMPORARY: Commenting out backend sync since API is not ready
      /*
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/sync-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            clerk_id: user.id,
            email: user.primaryEmailAddress?.emailAddress,
            full_name: user.fullName || 'User',
            role: role
        })
      })

      if (!response.ok) throw new Error('Failed to set role')
      */
      
      // Update Clerk metadata
      await user.update({
        unsafeMetadata: { role } 
      })

      // The backend needs to update public metadata via Clerk Secret.
      // But for optimistic UI, we can just redirect.
      router.push(`/${role}`)

    } catch (error) {
       console.error(error)
       // toast.error('Failed to set role. Please try again.')
       setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-bg relative overflow-hidden px-6">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />
        
        <div className="z-10 relative w-full max-w-2xl text-center">
            <h1 className="font-syne font-bold text-3xl md:text-4xl text-text mb-4">Welcome to HAQ, {user.firstName}</h1>
            <p className="text-muted text-lg mb-12">Please select how you will be using the platform.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                
                {/* Builder Card */}
                <button 
                  onClick={() => selectRole('builder')}
                  disabled={loading}
                  className="bg-surface border border-border/60 hover:border-primary/50 group rounded-2xl p-8 flex flex-col items-center text-center transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/5"
                >
                    <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-primary/10 transition-all">
                        <Building2 className="w-8 h-8 text-primary" />
                    </div>
                    <h3 className="font-syne font-bold text-xl text-text mb-2">I'm a Builder</h3>
                    <p className="text-sm text-muted">I want to post projects, hire contractors, and secure payments in escrow.</p>
                </button>

                {/* Contractor Card */}
                <button 
                  onClick={() => selectRole('contractor')}
                  disabled={loading}
                  className="bg-surface border border-border/60 hover:border-primary/50 group rounded-2xl p-8 flex flex-col items-center text-center transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/5"
                >
                    <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-primary/10 transition-all">
                        <HardHat className="w-8 h-8 text-text" />
                    </div>
                    <h3 className="font-syne font-bold text-xl text-text mb-2">I'm a Contractor</h3>
                    <p className="text-sm text-muted">I want to find projects, submit milestones, and get guaranteed payouts.</p>
                </button>

            </div>
        </div>
    </div>
  )
}
