'use client'

import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { useState, useEffect, useMemo } from 'react'
import { Building2, HardHat, ArrowRight, ArrowLeft, Check, Search, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'

const BUILDER_CATEGORIES = [
  "Residential",
  "Commercial",
  "Industrial",
  "Renovation",
  "Government Projects",
  "Infrastructure"
]

const CONTRACTOR_CATEGORIES = [
  "Building Construction",
  "Carpentry & Woodwork",
  "Demolition",
  "Electrical Wiring",
  "Excavation",
  "HVAC Systems",
  "Interior Design",
  "Landscaping",
  "Masonry",
  "Painting",
  "Plumbing",
  "Roadwork",
  "Roofing",
  "Scaffolding",
  "Tiling & Flooring",
  "Waterproofing",
]

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

const ADMIN_ROLES = new Set(['admin', 'super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'])

const resolveDashboardPath = (rawRole?: string | null) => {
  const role = String(rawRole || '').toLowerCase()
  if (!role) return null
  if (role === 'builder' || role === 'contractor') return `/${role}`
  if (ADMIN_ROLES.has(role)) return '/admin'
  return null
}

export default function OnboardingPage() {
  const { user, isLoaded } = useUser()
  const router = useRouter()
  
  const [step, setStep] = useState<1 | 2>(1)
  const [loading, setLoading] = useState(false)
  const [selectedRole, setSelectedRole] = useState<'builder' | 'contractor' | null>(null)
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    if (!isLoaded) return

    if (!user) {
      router.push('/sign-in')
      return
    }

    const role = (user.publicMetadata?.role as string) || (user.unsafeMetadata?.role as string)
    const dashboardPath = resolveDashboardPath(role)
    if (dashboardPath) {
      router.push(dashboardPath)
      return
    }

    let active = true
    const resolveFallbackRole = async () => {
      try {
        const response = await fetch('/api/auth/resolve-role', {
          method: 'GET',
          cache: 'no-store',
        })

        if (!active || !response.ok) return

        const payload = (await response.json()) as { dashboardPath?: string }
        if (payload.dashboardPath && payload.dashboardPath !== '/onboarding') {
          router.push(payload.dashboardPath)
        }
      } catch {
        // Keep user on onboarding when role cannot be resolved.
      }
    }

    void resolveFallbackRole()

    return () => {
      active = false
    }
  }, [isLoaded, router, user])

  const availableCategories = selectedRole === 'builder' ? BUILDER_CATEGORIES : CONTRACTOR_CATEGORIES
  
  const filteredCategories = useMemo(() => {
    return availableCategories.filter(c => c.toLowerCase().includes(searchQuery.toLowerCase()))
  }, [searchQuery, availableCategories])

  if (!isLoaded || !user) return <div className="min-h-screen bg-bg flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
  
  // If already onboarded, render nothing while redirecting
  const existingRole = ((user.publicMetadata?.role as string) || (user.unsafeMetadata?.role as string) || null)
  if (resolveDashboardPath(existingRole)) {
    return <div className="min-h-screen bg-bg flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
  }

  const handleRoleSelection = (role: 'builder' | 'contractor') => {
    setSelectedRole(role)
    setSelectedCategories([]) // Reset categories when role changes
    setSearchQuery('')
    setStep(2)
  }

  const toggleCategory = (category: string) => {
    setSelectedCategories(prev => {
      if (prev.includes(category)) return prev.filter(c => c !== category)
      return [...prev, category]
    })
  }

  const handleCompleteSetup = async () => {
    if (!selectedRole) return
    if (selectedCategories.length === 0) {
      toast.error(`Please select at least one ${selectedRole === 'builder' ? 'project type' : 'service category'}`)
      return
    }

    setLoading(true)
    try {
      // 1. Update Clerk metadata first for persistent UI state
      await user.update({
        unsafeMetadata: { 
          role: selectedRole,
          categories: selectedCategories
        } 
      })

      // 2. Send Categories to backend (skip while in dummy mode)
      if (!USE_DUMMY_DATA) {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')
        const response = await fetch(`${apiUrl}/api/users/categories`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.id}`
          },
          body: JSON.stringify({ categories: selectedCategories })
        })

        if (!response.ok) {
          console.error('Backend sync failed, but proceeding since Clerk state updated')
        }
      }

      toast.success('Setup complete! Redirecting to your dashboard...')
      router.push(`/${selectedRole}`)

    } catch (error) {
      console.error(error)
      toast.error('Failed to complete setup. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-bg relative overflow-hidden px-6 py-12">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />
        
        <div className="z-10 relative w-full max-w-2xl">
            
            {/* Step Indicators */}
            <div className="flex items-center justify-center gap-4 mb-12">
              <div className={`flex items-center justify-center w-8 h-8 rounded-full font-bold text-sm transition-colors ${step >= 1 ? 'bg-primary text-bg' : 'bg-surface text-muted border border-border/60'}`}>1</div>
              <div className={`h-px w-16 transition-colors ${step >= 2 ? 'bg-primary' : 'bg-border'}`} />
              <div className={`flex items-center justify-center w-8 h-8 rounded-full font-bold text-sm transition-colors ${step >= 2 ? 'bg-primary text-bg' : 'bg-surface text-muted border border-border/60'}`}>2</div>
            </div>

            {/* STEP 1: Role Selection */}
            {step === 1 && (
              <div className="text-center animate-in fade-in slide-in-from-bottom-4 duration-500 fill-mode-both">
                <h1 className="font-syne font-bold text-3xl md:text-4xl text-text mb-4">Welcome to HAQ, {user.firstName}</h1>
                <p className="text-muted text-lg mb-12">Please select how you will be using the platform.</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                    {/* Builder Card */}
                    <button 
                      onClick={() => handleRoleSelection('builder')}
                      className="bg-surface border border-border/60 hover:border-primary/50 group rounded-2xl p-8 flex flex-col items-center text-center transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/5 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-bg"
                    >
                        <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-primary/10 transition-all">
                            <Building2 className="w-8 h-8 text-primary" />
                        </div>
                        <h3 className="font-syne font-bold text-xl text-text mb-2">I&apos;m a Builder</h3>
                        <p className="text-sm text-muted">I want to post projects, hire contractors, and secure payments in escrow.</p>
                    </button>

                    {/* Contractor Card */}
                    <button 
                      onClick={() => handleRoleSelection('contractor')}
                      className="bg-surface border border-border/60 hover:border-primary/50 group rounded-2xl p-8 flex flex-col items-center text-center transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/5 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-bg"
                    >
                        <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-primary/10 transition-all">
                            <HardHat className="w-8 h-8 text-text" />
                        </div>
                        <h3 className="font-syne font-bold text-xl text-text mb-2">I&apos;m a Contractor</h3>
                        <p className="text-sm text-muted">I want to find projects, submit milestones, and get guaranteed payouts.</p>
                    </button>
                </div>
              </div>
            )}

            {/* STEP 2: Category Selection */}
            {step === 2 && selectedRole && (
              <div className="bg-surface border border-border/60 rounded-3xl p-6 md:p-10 shadow-xl animate-in fade-in slide-in-from-right-8 duration-500 fill-mode-both">
                <button 
                  onClick={() => setStep(1)} 
                  className="flex items-center gap-2 text-sm text-muted hover:text-text mb-6 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> Back to roles
                </button>
                
                <h2 className="font-syne font-bold text-2xl md:text-3xl text-text mb-2">
                  {selectedRole === 'builder' ? 'What types of projects do you build?' : 'What services do you offer?'}
                </h2>
                <p className="text-muted mb-8">
                  {selectedRole === 'builder' 
                    ? 'Select your primary focus areas. This helps us match you with the right contractors.' 
                    : 'Select your specializations. Builders use these to find and hire you.'}
                </p>

                <div className="relative mb-6">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-card border border-border/60 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl pl-12 pr-4 py-4 text-sm text-text placeholder:text-muted transition-all outline-none shadow-inner"
                  />
                </div>

                <div className="flex flex-wrap gap-3 mb-10 min-h-[120px] content-start">
                  {filteredCategories.length > 0 ? filteredCategories.map(category => {
                    const isSelected = selectedCategories.includes(category)
                    return (
                      <button
                        key={category}
                        onClick={() => toggleCategory(category)}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all duration-200
                          ${isSelected 
                            ? 'border-primary bg-primary/10 text-primary shadow-[0_0_15px_rgba(var(--color-primary),0.1)]' 
                            : 'border-border/60 bg-card text-muted hover:text-text hover:border-border hover:-translate-y-0.5 hover:shadow-sm'}
                        `}
                      >
                        {category}
                        {isSelected && <Check className="w-4 h-4 ml-1" />}
                      </button>
                    )
                  }) : (
                    <div className="w-full h-full flex flex-col items-center justify-center py-8 text-muted text-sm border border-dashed border-border/60 rounded-xl bg-card/50">
                      <p>No matches found for &quot;{searchQuery}&quot;</p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-6 border-t border-border/50">
                  <span className="text-sm font-medium text-muted">
                    {selectedCategories.length} selected
                  </span>
                  
                  <button
                    onClick={handleCompleteSetup}
                    disabled={loading || selectedCategories.length === 0}
                    className="flex items-center gap-2 bg-text text-bg hover:bg-muted font-bold px-8 py-3.5 rounded-xl transition-all hover:scale-[1.02] shadow-[0_4px_15px_rgba(255,255,255,0.05)] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 text-sm"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (
                      <>
                        Complete Setup <ArrowRight className="w-4 h-4 ml-1" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
        </div>
    </div>
  )
}
