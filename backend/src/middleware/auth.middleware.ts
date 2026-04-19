import type { NextFunction, Request, Response } from 'express'

declare global {
  namespace Express {
    interface Request {
      clerkUserId?: string
    }
  }
}

export type AuthedRequest = Request & { clerkUserId?: string }

export const getAuth = (req: Request) => {
  const rawAuth = String(req.headers.authorization || '').trim()
  if (!rawAuth) return { userId: null }

  const value = rawAuth.toLowerCase().startsWith('bearer ')
    ? rawAuth.slice(7).trim()
    : rawAuth

  if (!value || value === 'undefined' || value === 'null') {
    return { userId: null }
  }

  return { userId: value }
}

export const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })

  req.clerkUserId = userId
  next()
}
