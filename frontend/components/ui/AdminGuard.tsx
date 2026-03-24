'use client'

import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

interface AdminGuardProps {
  children: React.ReactNode
  allowedRoles?: string[]
}

export function AdminGuard({ children, allowedRoles }: AdminGuardProps) {
  const { user, isLoaded } = useUser()
  const router = useRouter()

  useEffect(() => {
    if (!isLoaded) return

    const role = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string)
    
    // Map generic admin to super_admin
    const mappedRole = role === 'admin' ? 'super_admin' : role

    if (!mappedRole || !['super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'].includes(mappedRole)) {
      router.replace('/builder') // Redirect to normal dashboard
      return
    }

    if (allowedRoles && allowedRoles.length > 0) {
      if (mappedRole !== 'super_admin' && !allowedRoles.includes(mappedRole)) {
        router.replace('/admin') // Redirect to base admin page if unauthorized for specific route
      }
    }
  }, [user, isLoaded, allowedRoles, router])

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  return <>{children}</>
}
