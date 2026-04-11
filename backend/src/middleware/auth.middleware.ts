import type { NextFunction, Request, Response } from 'express'

declare global {
  namespace Express {
    interface Request {
      clerkUserId?: string
    }
  }
}

export type AuthedRequest = Request & { clerkUserId?: string }

export const getAuth = (req: Request) => ({
  userId: req.headers.authorization?.split(' ')[1] || null,
})

export const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })

  req.clerkUserId = userId
  next()
}
