'use client'

import { useEffect } from 'react'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'

type ResolveRoleResponse = {
  role: string | null
  dashboardPath: string
}

export default function AuthRedirectPage() {
  const { user, isLoaded } = useUser()
  const router = useRouter()

  useEffect(() => {
    if (!isLoaded) return

    if (!user) {
      router.replace('/sign-in')
      return
    }

    let active = true
    const resolveAndRedirect = async () => {
      try {
        const response = await fetch('/api/auth/resolve-role', {
          method: 'GET',
          cache: 'no-store',
        })

        if (!active) return

        if (response.ok) {
          const payload = (await response.json()) as ResolveRoleResponse
          router.replace(payload.dashboardPath || '/onboarding')
          return
        }
      } catch {
        // Fall through to onboarding fallback.
      }

      if (active) {
        router.replace('/onboarding')
      }
    }

    void resolveAndRedirect()

    return () => {
      active = false
    }
  }, [isLoaded, router, user])

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  )
}
