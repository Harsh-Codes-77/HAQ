import { auth, currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

type SessionClaimsWithRole = {
  role?: string
  metadata?: { role?: string }
  publicMetadata?: { role?: string }
  unsafeMetadata?: { role?: string }
  public_metadata?: { role?: string }
  unsafe_metadata?: { role?: string }
}

const ADMIN_ROLES = new Set(['admin', 'super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'])

const resolveApiBase = (request?: Request) => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || '').replace(/\/$/, '')
  if (raw) {
    return raw.endsWith('/api') ? raw : `${raw}/api`
  }

  if (request) {
    try {
      return new URL('/api', request.url).toString().replace(/\/$/, '')
    } catch {
      // Fall through to local development fallback.
    }
  }

  return 'http://localhost:5000/api'
}

const normalizeRole = (rawRole?: unknown) => {
  if (typeof rawRole !== 'string') return null

  const role = rawRole.trim().toLowerCase()
  if (!role) return null

  if (role === 'builder' || role === 'contractor') return role
  if (ADMIN_ROLES.has(role)) return role
  return null
}

const getRoleFromSessionClaims = (sessionClaims: unknown) => {
  const claims = (sessionClaims || {}) as SessionClaimsWithRole
  return normalizeRole(
    claims.role
    || claims.metadata?.role
    || claims.publicMetadata?.role
    || claims.unsafeMetadata?.role
    || claims.public_metadata?.role
    || claims.unsafe_metadata?.role,
  )
}

const getDashboardPathFromRole = (role?: string | null) => {
  const normalized = normalizeRole(role)
  if (normalized === 'builder') return '/builder'
  if (normalized === 'contractor') return '/contractor'
  if (normalized && ADMIN_ROLES.has(normalized)) return '/admin/overview'
  return '/onboarding'
}

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeoutPromise = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs)
    })
    return (await Promise.race([promise, timeoutPromise])) as T | null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export async function GET(request: Request) {
  const { userId, sessionClaims } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const API_BASE = resolveApiBase(request)

  let role = getRoleFromSessionClaims(sessionClaims)

  if (!role) {
    try {
      const user = await withTimeout(currentUser(), 4000)
      role = normalizeRole(
        user?.publicMetadata?.role
        || user?.unsafeMetadata?.role,
      )
    } catch {
      // Fallback to backend lookup below.
    }
  }

  if (!role) {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 8000)

      let response: Response | null = null
      try {
        response = await fetch(`${API_BASE}/users/me`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${userId}`,
          },
        })
      } finally {
        clearTimeout(timeout)
      }

      if (response?.ok) {
        const profile = (await response.json()) as { role?: unknown }
        role = normalizeRole(profile.role)
      }
    } catch {
      // Swallow network errors and fallback to onboarding.
    }
  }

  const dashboardPath = getDashboardPathFromRole(role)
  const result = NextResponse.json({ role, dashboardPath })

  if (role) {
    result.cookies.set('haq_role_hint', role, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 30 * 60,
    })
  } else {
    result.cookies.set('haq_role_hint', '', {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 0,
    })
  }

  return result
}
