import { Router, type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import { supabase } from '../services/supabase.js'
import { syncAndGetUser } from '../services/user.service.js'

const router = Router()
type AuthedRequest = Request & { clerkUserId?: string }

const buildStubUploadResponse = (label = 'Payment+Proof') => ({
  url: `https://via.placeholder.com/800x600.png?text=${label}+${Date.now()}`,
  public_id: `stub_${Date.now()}`,
})

const PLACEHOLDER_ENV_VALUES = new Set([
  '',
  'xxxxx',
  'your_cloud_name',
  'your_api_key',
  'your_api_secret',
  'disabled',
  'none',
  'null',
  'undefined',
  'false',
  '0',
  'na',
  'n/a',
])

const normalizeEnv = (value?: string) => (value || '').trim()
const isPlaceholderEnv = (value?: string) => PLACEHOLDER_ENV_VALUES.has(normalizeEnv(value).toLowerCase())

const shouldUseCloudinary = (cloudName?: string, apiKey?: string, apiSecret?: string) => {
  return !isPlaceholderEnv(cloudName) && !isPlaceholderEnv(apiKey) && !isPlaceholderEnv(apiSecret)
}

const uploadToCloudinary = async (
  fileBuffer: Buffer,
  options: { folder: string; resource_type: 'auto' | 'image' },
) => {
  const cloudName = normalizeEnv(process.env.CLOUDINARY_CLOUD_NAME)
  const apiKey = normalizeEnv(process.env.CLOUDINARY_API_KEY)
  const apiSecret = normalizeEnv(process.env.CLOUDINARY_API_SECRET)

  if (!shouldUseCloudinary(cloudName, apiKey, apiSecret)) {
    return null
  }

  const { v2: cloudinary } = await import('cloudinary')
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret })

  const result: any = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, uploadResult) => {
      if (error) reject(error)
      else resolve(uploadResult)
    })
    stream.end(fileBuffer)
  })

  return result
}

const getAuth = (req: Request) => ({ userId: req.headers.authorization?.split(' ')[1] || null })
const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
}

const PAYMENT_PROOF_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf', 'heic', 'heif'])
const PAYMENT_PROOF_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
])

const isSupportedPaymentProof = (file: Express.Multer.File) => {
  const ext = file.originalname.split('.').pop()?.toLowerCase() || ''
  return PAYMENT_PROOF_MIME_TYPES.has(file.mimetype) || PAYMENT_PROOF_EXTENSIONS.has(ext)
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (isSupportedPaymentProof(file)) cb(null, true)
    else cb(new Error('Invalid file type. Only JPEG, PNG, WebP, HEIC, and PDF are allowed.'))
  },
})

const paymentProofUpload = (req: Request, res: Response, next: NextFunction) => {
  upload.single('file')(req, res, (err) => {
    if (!err) return next()

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File too large. Maximum size is 10MB.' })
      }
      return res.status(400).json({ error: err.message || 'Invalid upload payload.' })
    }

    return res.status(400).json({ error: err.message || 'Invalid file upload.' })
  })
}

const AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (AVATAR_MIME_TYPES.has(file.mimetype)) cb(null, true)
    else cb(new Error('Invalid avatar type. Only image files are allowed.'))
  },
})

const avatarSingleUpload = (req: Request, res: Response, next: NextFunction) => {
  avatarUpload.single('file')(req, res, (err) => {
    if (!err) return next()

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Avatar file is too large. Maximum size is 5MB.' })
      }
      return res.status(400).json({ error: err.message || 'Invalid avatar upload payload.' })
    }

    return res.status(400).json({ error: err.message || 'Invalid avatar upload.' })
  })
}

// POST /api/uploads/payment-proof
// Uses Cloudinary if env vars are set, otherwise returns a local stub URL
router.post('/payment-proof', requireAuth, paymentProofUpload, async (req: AuthedRequest, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' })

    const cloudName = normalizeEnv(process.env.CLOUDINARY_CLOUD_NAME)
    const apiKey = normalizeEnv(process.env.CLOUDINARY_API_KEY)
    const apiSecret = normalizeEnv(process.env.CLOUDINARY_API_SECRET)

    // If Cloudinary is disabled or not configured, return a stub (development mode)
    if (!shouldUseCloudinary(cloudName, apiKey, apiSecret)) {
      console.warn('[upload] Cloudinary disabled/not configured — returning stub URL')
      return res.json(buildStubUploadResponse('Payment+Proof'))
    }

    const result = await uploadToCloudinary(req.file.buffer, {
      folder: 'haq/payment-proofs',
      resource_type: 'auto',
    })

    if (!result) {
      return res.json(buildStubUploadResponse('Payment+Proof'))
    }

    return res.json({ url: result.secure_url, public_id: result.public_id })
  } catch (err: any) {
    const message = String(err?.message || '')
    const looksLikeDisabledCloud = /cloud[_\s-]?name\s+is\s+disabled/i.test(message)
    const looksLikeCloudinaryConfigError = /must\s+supply\s+api_(key|secret)|invalid\s+cloud\s+name/i.test(message)

    if (looksLikeDisabledCloud || looksLikeCloudinaryConfigError) {
      console.warn(`[upload] Cloudinary misconfigured (${message}) — returning stub URL`)
      return res.json(buildStubUploadResponse('Payment+Proof'))
    }

    console.error('upload error:', err)
    return res.status(500).json({ error: err.message || 'Upload failed' })
  }
})

// POST /api/uploads/avatar
// Uploads profile photo and stores URL in users.profile_photo_url
router.post('/avatar', requireAuth, avatarSingleUpload, async (req: AuthedRequest, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No avatar file uploaded' })

    const dbUser = await syncAndGetUser(req.clerkUserId!)
    let avatarUrl = buildStubUploadResponse('Avatar').url

    try {
      const uploaded = await uploadToCloudinary(req.file.buffer, {
        folder: 'haq/avatars',
        resource_type: 'image',
      })

      if (uploaded?.secure_url) avatarUrl = uploaded.secure_url
    } catch (uploadErr: any) {
      const message = String(uploadErr?.message || '')
      const looksLikeCloudinaryConfigError =
        /cloud[_\s-]?name\s+is\s+disabled|must\s+supply\s+api_(key|secret)|invalid\s+cloud\s+name/i.test(message)

      if (looksLikeCloudinaryConfigError) {
        console.warn(`[upload][avatar] Cloudinary misconfigured (${message}) — using stub URL`)
      } else {
        throw uploadErr
      }
    }

    const { error } = await supabase
      .from('users')
      .update({ profile_photo_url: avatarUrl, updated_at: new Date().toISOString() })
      .eq('id', dbUser.id)

    if (error) throw error

    return res.json({ url: avatarUrl })
  } catch (err: any) {
    console.error('avatar upload error:', err)
    return res.status(500).json({ error: err.message || 'Avatar upload failed' })
  }
})

// POST /api/uploads/single
// General single-file image upload — used by milestone proof submit page
router.post('/single', requireAuth, paymentProofUpload, async (req: AuthedRequest, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' })

    const cloudName = normalizeEnv(process.env.CLOUDINARY_CLOUD_NAME)
    const apiKey = normalizeEnv(process.env.CLOUDINARY_API_KEY)
    const apiSecret = normalizeEnv(process.env.CLOUDINARY_API_SECRET)

    if (!shouldUseCloudinary(cloudName, apiKey, apiSecret)) {
      console.warn('[upload/single] Cloudinary not configured — returning stub URL')
      return res.json(buildStubUploadResponse('Proof'))
    }

    const result = await uploadToCloudinary(req.file.buffer, {
      folder: 'haq/milestone-proofs',
      resource_type: 'auto',
    })

    if (!result) return res.json(buildStubUploadResponse('Proof'))

    return res.json({ url: result.secure_url, public_id: result.public_id })
  } catch (err: any) {
    const message = String(err?.message || '')
    const isConfigErr = /cloud[_\s-]?name\s+is\s+disabled|must\s+supply\s+api_(key|secret)|invalid\s+cloud\s+name/i.test(message)
    if (isConfigErr) {
      console.warn(`[upload/single] Cloudinary misconfigured — stub URL`)
      return res.json(buildStubUploadResponse('Proof'))
    }
    console.error('upload/single error:', err)
    return res.status(500).json({ error: err.message || 'Upload failed' })
  }
})

// POST /api/uploads/kyc-document
// Uploads a KYC document file and creates a kyc_documents row in DB
router.post('/kyc-document', requireAuth, paymentProofUpload, async (req: AuthedRequest, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' })

    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { document_type } = req.body

    const validTypes = ['aadhaar', 'pan', 'gst', 'bocw', 'insurance']
    if (!document_type || !validTypes.includes(document_type)) {
      return res.status(400).json({ error: 'Invalid document_type' })
    }

    // Try Cloudinary, fall back to stub
    let fileUrl: string
    try {
      const cloudName = normalizeEnv(process.env.CLOUDINARY_CLOUD_NAME)
      const apiKey = normalizeEnv(process.env.CLOUDINARY_API_KEY)
      const apiSecret = normalizeEnv(process.env.CLOUDINARY_API_SECRET)

      if (shouldUseCloudinary(cloudName, apiKey, apiSecret)) {
        const result = await uploadToCloudinary(req.file.buffer, {
          folder: `haq/kyc/${document_type}`,
          resource_type: 'auto',
        })
        fileUrl = result?.secure_url || buildStubUploadResponse('KYC').url
      } else {
        fileUrl = buildStubUploadResponse('KYC').url
      }
    } catch {
      fileUrl = buildStubUploadResponse('KYC').url
    }

    // Upsert record in kyc_documents (replace previous pending for same type)
    const { error: deleteErr } = await supabase
      .from('kyc_documents')
      .delete()
      .eq('user_id', dbUser.id)
      .eq('document_type', document_type)
      .eq('status', 'pending')

    if (deleteErr) console.warn('[kyc-document] cleanup error:', deleteErr.message)

    const { error } = await supabase.from('kyc_documents').insert({
      user_id: dbUser.id,
      document_type,
      file_url: fileUrl,
      status: 'pending',
      created_at: new Date().toISOString(),
    })

    if (error) throw error

    console.log(`[KYC] ${document_type} uploaded by user ${dbUser.id} — pending admin review`)

    return res.json({ success: true, url: fileUrl, status: 'pending' })
  } catch (err: any) {
    console.error('upload/kyc-document error:', err)
    return res.status(500).json({ error: err.message || 'KYC upload failed' })
  }
})

export default router

