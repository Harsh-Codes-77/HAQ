'use client'

import { useEffect } from 'react'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'

type ResolveRoleResponse = {
  role: string | null
  dashboardPath: string
}

const ADMIN_ROLES = new Set(['admin', 'super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'])

const getDashboardPathFromRole = (rawRole?: string | null) => {
  const role = String(rawRole || '').toLowerCase()
  if (!role) return null
  if (role === 'builder' || role === 'contractor') return `/${role}`
  if (ADMIN_ROLES.has(role)) return '/admin'
  return null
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

    const metadataRole =
      (user.publicMetadata?.role as string | undefined)
      || (user.unsafeMetadata?.role as string | undefined)
    const metadataDashboardPath = getDashboardPathFromRole(metadataRole)
    if (metadataDashboardPath) {
      router.replace(metadataDashboardPath)
      return
    }

    let active = true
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
