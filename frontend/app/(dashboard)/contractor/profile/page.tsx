'use client'

import { useState, useEffect, useMemo } from 'react'
import { useUser, useAuth } from '@clerk/nextjs'
import { Search, Save, Loader2, Check, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'

const AVAILABLE_CATEGORIES = [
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

export default function ContractorProfilePage() {
  const { user, isLoaded } = useUser()
  const { getToken } = useAuth()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [hasActiveOrders, setHasActiveOrders] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    const fetchProfile = async () => {
      if (!user) return

      if (USE_DUMMY_DATA) {
        setSelectedCategories([
          'Building Construction',
          'Electrical Wiring',
          'Plumbing',
          'Tiling & Flooring',
        ])
        return
      }

      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
        const response = await fetch(`${apiUrl}/api/users/me`, {
           headers: { 'Authorization': `Bearer ${user.id}` }
        })
        if (response.ok) {
           const data = await response.json()
           if (data.categories) {
             setSelectedCategories(data.categories)
           }
        }
      } catch (error) {
        console.error("Failed to fetch profile from DB", error)
      }
    }
    
    if (isLoaded) fetchProfile()
  }, [user, isLoaded])

  const filteredCategories = useMemo(() => {
    return AVAILABLE_CATEGORIES.filter(c => c.toLowerCase().includes(searchQuery.toLowerCase()))
  }, [searchQuery])

  const toggleCategory = (category: string) => {
    if (hasActiveOrders) return
    
    setSelectedCategories(prev => {
      if (prev.includes(category)) {
        return prev.filter(c => c !== category)
      } else {
        return [...prev, category]
      }
    })
  }

  const handleSave = async () => {
    if (!user) return
    setIsSaving(true)
    try {
      if (USE_DUMMY_DATA) {
        toast.success('Profile categories updated successfully! (dummy mode)')
        return
      }

      // 1. Update Clerk metadata for UI persistence
      await user.update({
        unsafeMetadata: {
          ...user.unsafeMetadata,
          categories: selectedCategories
        }
      })
      
      // 2. Sync to Backend DB
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
      const response = await fetch(`${apiUrl}/api/users/categories`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.id}`
        },
        body: JSON.stringify({ categories: selectedCategories })
      })

      if (!response.ok) {
        throw new Error('Failed to update categories in database')
      }

      toast.success('Profile categories updated successfully!')
    } catch (error) {
      console.error(error)
      toast.error('Failed to update categories')
    } finally {
      setIsSaving(false)
    }
  }

  if (!isLoaded) {
    return <div className="min-h-[60vh] flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border/50 pb-6">
        <div>
          <h1 className="font-syne font-bold text-3xl text-text">My Profile & Setup</h1>
          <p className="text-muted text-sm mt-1">Manage your service categories and contractor information.</p>
        </div>
        
        {/* Developer Mock Toggle */}
        <div className="bg-surface border border-primary/20 rounded-xl p-3 flex items-center gap-3 shadow-sm">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-primary uppercase tracking-wider">Demo Mode</span>
            <span className="text-xs text-muted font-medium">Simulate Active Projects</span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input 
              type="checkbox" 
              className="sr-only peer" 
              checked={hasActiveOrders}
              onChange={(e) => setHasActiveOrders(e.target.checked)} 
            />
            <div className="w-11 h-6 bg-card peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-bg after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-text after:border-border after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary border border-border/50"></div>
          </label>
        </div>
      </div>

      {hasActiveOrders && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-2xl p-5 flex gap-4 text-yellow-500/90 items-start shadow-sm flex-col md:flex-row">
          <div className="w-10 h-10 rounded-full bg-yellow-500/10 flex items-center justify-center shrink-0">
             <AlertCircle className="w-5 h-5 text-yellow-500" />
          </div>
          <div className="flex-1 text-sm pt-0.5">
            <strong className="block font-syne font-bold text-base mb-1 text-yellow-500">Categories Locked</strong>
            <p className="opacity-90 leading-relaxed">You currently have active projects on the platform. Changing your service categories is restricted to prevent service disruption to builders. Please complete your ongoing projects before updating these settings.</p>
          </div>
        </div>
      )}

      <div className="bg-surface border border-border/60 rounded-2xl p-6 md:p-8 relative overflow-hidden shadow-sm">
        
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-syne font-semibold text-text flex items-center gap-2">
            Service Categories
          </h2>
          <span className="text-sm font-medium bg-card px-3 py-1 rounded-full border border-border text-muted shrink-0">
            {selectedCategories.length} Selected
          </span>
        </div>

        <div className="relative mb-8">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted pointer-events-none" />
          <input
            type="text"
            placeholder="Search categories (e.g. Electrical, Plumbing...)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            disabled={hasActiveOrders}
            className="w-full bg-card border border-border/60 hover:border-primary/50 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl pl-11 pr-4 py-3.5 text-sm text-text placeholder:text-muted transition-all outline-none disabled:opacity-50 disabled:cursor-not-allowed"
          />
        </div>

        <div className="flex flex-wrap gap-2.5 mb-8 min-h-[100px] content-start">
          {filteredCategories.length > 0 ? filteredCategories.map(category => {
            const isSelected = selectedCategories.includes(category)
            return (
              <button
                key={category}
                disabled={hasActiveOrders}
                onClick={() => toggleCategory(category)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all duration-200
                  ${isSelected 
                    ? 'border-primary bg-primary/10 text-primary shadow-[0_0_15px_rgba(var(--color-primary),0.1)]' 
                    : 'border-border/60 bg-card text-muted hover:text-text hover:border-border'}
                  ${hasActiveOrders ? 'opacity-50 cursor-not-allowed hover:border-border/60 hover:text-muted' : 'hover:-translate-y-0.5 hover:shadow-sm'}
                `}
              >
                {category}
                {isSelected && <Check className="w-4 h-4 ml-1" />}
              </button>
            )
          }) : (
            <div className="w-full h-full flex items-center justify-center py-8 text-muted text-sm border border-dashed border-border/60 rounded-xl bg-card/50">
              No categories found matching &quot;{searchQuery}&quot;
            </div>
          )}
        </div>

        <div className="flex justify-end pt-6 border-t border-border/50">
          <button
            onClick={handleSave}
            disabled={isSaving || hasActiveOrders}
            className="flex items-center gap-2 bg-text text-bg hover:bg-muted font-bold px-6 py-3 rounded-xl transition-all hover:scale-[1.02] shadow-[0_4px_15px_rgba(255,255,255,0.05)] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 text-sm"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>

      </div>
    </div>
  )
}
