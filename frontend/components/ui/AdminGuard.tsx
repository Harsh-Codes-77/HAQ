'use client'

import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

interface AdminGuardProps {
  children: React.ReactNode
  allowedRoles?: string[]
}

export function AdminGuard({ children, allowedRoles }: AdminGuardProps) {
  const { user, isLoaded } = useUser()
  const router = useRouter()
  const metadataRole = ((user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string) || null)
  const [fallbackRole, setFallbackRole] = useState<string | null>(null)
  const [fallbackChecked, setFallbackChecked] = useState(false)

  const effectiveRole = useMemo(() => {
    return String(metadataRole || fallbackRole || '').toLowerCase() || null
  }, [fallbackRole, metadataRole])

  const roleReady = Boolean(metadataRole) || fallbackChecked

  useEffect(() => {
    if (!isLoaded || !user?.id || metadataRole) return

    let active = true
    const resolveFallbackRole = async () => {
      try {
        const response = await fetch('/api/auth/resolve-role', {
          method: 'GET',
          cache: 'no-store',
        })

        if (!response.ok) return
        const payload = (await response.json()) as { role?: string | null }

        if (active) {
          setFallbackRole(payload.role ? String(payload.role).toLowerCase() : null)
        }
      } catch {
        // Ignore network failures and let regular redirects handle fallback.
      } finally {
        if (active) setFallbackChecked(true)
      }
    }

    void resolveFallbackRole()

    return () => {
      active = false
    }
  }, [isLoaded, metadataRole, user?.id])

  useEffect(() => {
    if (!isLoaded) return
    if (!user) {
      router.replace('/sign-in')
      return
    }
    if (!roleReady) return

    const role = effectiveRole

    // Map generic admin to super_admin
    const mappedRole = role === 'admin' ? 'super_admin' : role

    if (!mappedRole || !['super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'].includes(mappedRole)) {
      if (role === 'contractor') {
        router.replace('/contractor')
      } else if (role === 'builder') {
        router.replace('/builder')
      } else {
        router.replace('/auth-redirect')
      }
      return
    }

    if (allowedRoles && allowedRoles.length > 0) {
      if (mappedRole !== 'super_admin' && !allowedRoles.includes(mappedRole)) {
        router.replace('/admin') // Redirect to base admin page if unauthorized for specific route
      }
    }
  }, [allowedRoles, effectiveRole, isLoaded, roleReady, router, user])

  if (!isLoaded || !roleReady) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  return <>{children}</>
}
