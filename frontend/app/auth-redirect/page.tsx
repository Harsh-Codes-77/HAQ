'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

type ResolveRoleResponse = {
  role?: string | null
  dashboardPath?: string
}

export default function AuthRedirectPage() {
  const router = useRouter()

  useEffect(() => {
    let active = true

    // Absolute fallback so this screen can never spin forever.
    const hardFallback = setTimeout(() => {
      if (active) {
        router.replace('/onboarding')
      }
    }, 12000)

    const resolveAndRedirect = async () => {
      try {
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 8000)

        const response = await fetch('/api/auth/resolve-role', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        })

        clearTimeout(timeout)

        if (!active) return

        if (response.status === 401) {
          router.replace('/sign-in')
          return
        }

        if (response.ok) {
          const payload = (await response.json()) as ResolveRoleResponse
          const dashboardPath = payload.dashboardPath
          router.replace(typeof dashboardPath === 'string' && dashboardPath.length > 0 ? dashboardPath : '/onboarding')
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
      clearTimeout(hardFallback)
    }
  }, [router])

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  )
}
