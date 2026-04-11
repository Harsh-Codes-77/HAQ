import type { NextFunction, Request, Response } from 'express'
import type { ZodTypeAny } from 'zod'

declare global {
  namespace Express {
    interface Request {
      validatedBody?: unknown
    }
  }
}

export const validateBody = <TSchema extends ZodTypeAny>(schema: TSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed',
        fieldErrors: parsed.error.flatten().fieldErrors,
      })
    }

    req.validatedBody = parsed.data
    next()
  }
}
