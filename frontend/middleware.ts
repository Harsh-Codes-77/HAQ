import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

const isProtectedRoute = createRouteMatcher([
  '/builder(.*)',
  '/contractor(.*)',
  '/dashboard(.*)',
  '/onboarding(.*)',
  '/auth-redirect(.*)',
  '/admin(.*)',
])

const isBuilderRoute = createRouteMatcher(['/builder(.*)'])
const isContractorRoute = createRouteMatcher(['/contractor(.*)'])
const isAdminRoute = createRouteMatcher(['/admin(.*)'])

type SessionClaimsWithRole = {
  role?: string
  metadata?: { role?: string }
  publicMetadata?: { role?: string }
  unsafeMetadata?: { role?: string }
  public_metadata?: { role?: string }
  unsafe_metadata?: { role?: string }
}

const isAdminRole = (rawRole?: string) => {
  const role = String(rawRole || '').toLowerCase()
  return ['admin', 'super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'].includes(role)
}

const normalizeRole = (rawRole?: string | null) => {
  const role = String(rawRole || '').toLowerCase()
  return role || null
}

const getRoleFromSessionClaims = (sessionClaims: unknown) => {
  const claims = (sessionClaims || {}) as SessionClaimsWithRole
  return (
    claims.role
    || claims.metadata?.role
    || claims.publicMetadata?.role
    || claims.unsafeMetadata?.role
    || claims.public_metadata?.role
    || claims.unsafe_metadata?.role
    || null
  )
}

export default clerkMiddleware(async (auth, req) => {
  const { userId, sessionClaims } = await auth()
  const claimsRole = normalizeRole(getRoleFromSessionClaims(sessionClaims))
  const cookieRole = normalizeRole(req.cookies.get('haq_role_hint')?.value)
  const role = claimsRole || cookieRole || ''

  if (req.nextUrl.pathname === '/admin') {
    return NextResponse.redirect(new URL('/admin/overview', req.url))
  }

  if (req.nextUrl.pathname === '/' && userId) {
    if (isAdminRole(role)) {
      return NextResponse.redirect(new URL('/admin/overview', req.url))
    }

    if (role === 'builder') {
      return NextResponse.redirect(new URL('/builder', req.url))
    }

    if (role === 'contractor') {
      return NextResponse.redirect(new URL('/contractor', req.url))
    }

    return NextResponse.redirect(new URL('/auth-redirect', req.url))
  }

  if (isProtectedRoute(req)) {
    await auth.protect()

    if (userId) {
      if (isBuilderRoute(req) && isAdminRole(role)) {
        return NextResponse.redirect(new URL('/admin/overview', req.url))
      }

      if (isContractorRoute(req) && isAdminRole(role)) {
        return NextResponse.redirect(new URL('/admin/overview', req.url))
      }

      // Redirect builders trying to access contractor routes
      if (isContractorRoute(req) && role === 'builder') {
        return NextResponse.redirect(new URL('/builder', req.url))
      }

      // Redirect contractors trying to access builder routes
      if (isBuilderRoute(req) && role === 'contractor') {
        return NextResponse.redirect(new URL('/contractor', req.url))
      }

      // Only users with role=admin (or legacy mapped admin sub-roles) can access /admin/*
      if (isAdminRoute(req) && !role) {
        return NextResponse.redirect(new URL('/auth-redirect', req.url))
      }

      if (isAdminRoute(req) && !isAdminRole(role)) {
        return NextResponse.redirect(new URL('/', req.url))
      }
    }
  }
})

export const config = {
  matcher: ['/((?!.*\\..*|_next).*)', '/', '/(api|trpc)(.*)'],
}
