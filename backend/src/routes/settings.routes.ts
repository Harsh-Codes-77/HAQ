import { Router, type NextFunction, type Request, type Response } from 'express'
import { clerkClient } from '@clerk/clerk-sdk-node'
import { z } from 'zod'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

const settingsRoutes = Router()
const utilsRoutes = Router()

type AuthedRequest = Request & { clerkUserId?: string }

type IfscLookupResult = {
  bank: string
  branch: string
  city: string
  state: string
}

const ifscCache: Record<string, { expiresAt: number; data: IfscLookupResult }> = {}

const profileSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  company_name: z.string().trim().max(120).optional().nullable(),
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
  bio: z.string().trim().max(300).optional().nullable(),
})

const bankSchema = z.object({
  account_holder: z.string().trim().min(2).max(120),
  bank_name: z.string().trim().min(2).max(120),
  account_number: z.string().regex(/^\d{9,18}$/),
  ifsc: z.string().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/),
  account_type: z.enum(['savings', 'current', 'od']),
})

const getAuth = (req: Request) => ({ userId: req.headers.authorization?.split(' ')[1] || null })

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
}

const splitFullName = (fullName: string) => {
  const parts = fullName.trim().split(/\s+/)
  const firstName = parts.shift() || fullName.trim()
  const lastName = parts.join(' ')
  return { firstName, lastName: lastName || undefined }
}

const maskAccountNumber = (value: string) => {
  if (value.length <= 8) return `${value.slice(0, 2)}${'X'.repeat(Math.max(0, value.length - 4))}${value.slice(-2)}`
  const hiddenCount = value.length - 8
  return `${value.slice(0, 4)}${'X'.repeat(hiddenCount)}${value.slice(-4)}`
}

const encodeAccountNumber = (value: string) => Buffer.from(value, 'utf8').toString('base64')

settingsRoutes.get('/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)

    const { data: userRow, error: userError } = await supabase
      .from('users')
      .select(
        `
          id,
          clerk_id,
          full_name,
          email,
          phone,
          city,
          state,
          bio,
          company_name,
          profile_photo_url,
          aadhaar_verified,
          gst_number,
          pan_number,
          pan_verified,
          bank_account_holder,
          bank_name,
          bank_account_masked,
          bank_ifsc,
          bank_account_type
        `,
      )
      .eq('id', dbUser.id)
      .single()

    if (userError) throw userError

    let clerkEmail: string | null = null
    let clerkPhone: string | null = null

    try {
      const clerkUser = await clerkClient.users.getUser(req.clerkUserId!)
      clerkEmail = clerkUser.emailAddresses[0]?.emailAddress || null
      clerkPhone = clerkUser.phoneNumbers[0]?.phoneNumber || null
    } catch (clerkErr: any) {
      console.warn('GET /api/settings/profile Clerk fallback warning:', clerkErr.message)
    }

    return res.json({
      profile: {
        ...userRow,
        email: clerkEmail || userRow.email,
        phone: clerkPhone || userRow.phone || null,
      },
    })
  } catch (err: any) {
    console.error('GET /api/settings/profile error:', err)
    return res.status(500).json({ error: err.message || 'Failed to fetch profile settings' })
  }
})

settingsRoutes.put('/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = profileSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors })
    }

    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { full_name, company_name, city, state, bio } = parsed.data

    const { firstName, lastName } = splitFullName(full_name)
    const clerkUpdatePayload: { firstName: string; lastName?: string } = {
      firstName,
    }
    if (lastName) clerkUpdatePayload.lastName = lastName

    await clerkClient.users.updateUser(req.clerkUserId!, clerkUpdatePayload)

    const { data: updated, error } = await supabase
      .from('users')
      .update({
        full_name,
        company_name: company_name || null,
        city,
        state,
        bio: bio || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', dbUser.id)
      .select('id, full_name, company_name, city, state, bio, profile_photo_url')
      .single()

    if (error) throw error

    return res.json({ success: true, user: updated })
  } catch (err: any) {
    console.error('PUT /api/settings/profile error:', err)
    return res.status(500).json({ error: err.message || 'Failed to update profile' })
  }
})

settingsRoutes.put('/bank', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = bankSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors })
    }

    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { account_holder, bank_name, account_number, ifsc, account_type } = parsed.data

    const masked = maskAccountNumber(account_number)
    const encrypted = encodeAccountNumber(account_number)

    const { data: updated, error } = await supabase
      .from('users')
      .update({
        bank_account_holder: account_holder,
        bank_name,
        bank_account_masked: masked,
        bank_account_encrypted: encrypted,
        bank_ifsc: ifsc,
        bank_account_type: account_type,
        updated_at: new Date().toISOString(),
      })
      .eq('id', dbUser.id)
      .select('bank_account_holder, bank_name, bank_account_masked, bank_ifsc, bank_account_type')
      .single()

    if (error) throw error

    return res.json({ success: true, bank: updated })
  } catch (err: any) {
    console.error('PUT /api/settings/bank error:', err)
    return res.status(500).json({ error: err.message || 'Failed to save bank details' })
  }
})

utilsRoutes.get('/ifsc/:ifsc', async (req: Request, res: Response) => {
  try {
    const ifsc = String(req.params.ifsc || '').trim().toUpperCase()

    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      return res.status(400).json({ error: 'Invalid IFSC format' })
    }

    const cached = ifscCache[ifsc]
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.data)
    }

    const response = await fetch(`https://ifsc.razorpay.com/${ifsc}`)

    if (!response.ok) {
      return res.status(response.status === 404 ? 404 : 502).json({ error: 'IFSC lookup failed' })
    }

    const payload = (await response.json()) as Record<string, unknown>
    const data: IfscLookupResult = {
      bank: String(payload.BANK || payload.bank || ''),
      branch: String(payload.BRANCH || payload.branch || ''),
      city: String(payload.CITY || payload.city || ''),
      state: String(payload.STATE || payload.state || ''),
    }

    if (!data.bank) {
      return res.status(404).json({ error: 'IFSC not found' })
    }

    ifscCache[ifsc] = {
      data,
      expiresAt: Date.now() + 60 * 60 * 1000,
    }

    return res.json(data)
  } catch (err: any) {
    console.error('GET /api/utils/ifsc/:ifsc error:', err)
    return res.status(500).json({ error: err.message || 'Failed to lookup IFSC' })
  }
})

export { utilsRoutes }
export default settingsRoutes
