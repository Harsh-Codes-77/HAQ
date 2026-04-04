import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

const isProtectedRoute = createRouteMatcher([
  '/builder(.*)',
  '/contractor(.*)',
  '/dashboard(.*)',
  '/onboarding(.*)',
  '/admin(.*)',
])

const isBuilderRoute = createRouteMatcher(['/builder(.*)'])
const isContractorRoute = createRouteMatcher(['/contractor(.*)'])

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    const { userId, sessionClaims } = await auth.protect()

    if (userId) {
      const role = (sessionClaims?.metadata as any)?.role as string | undefined

      // Redirect builders trying to access contractor routes
      if (isContractorRoute(req) && role === 'builder') {
        return NextResponse.redirect(new URL('/builder', req.url))
      }

      // Redirect contractors trying to access builder routes
      if (isBuilderRoute(req) && role === 'contractor') {
        return NextResponse.redirect(new URL('/contractor', req.url))
      }
    }
  }
})

export const config = {
  matcher: ['/((?!.*\\..*|_next).*)', '/', '/(api|trpc)(.*)'],
}
