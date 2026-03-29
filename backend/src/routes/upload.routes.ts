import { Router, type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'

const router = Router()
type AuthedRequest = Request & { clerkUserId?: string }

const buildStubUploadResponse = () => ({
  url: `https://via.placeholder.com/800x600.png?text=Payment+Proof+${Date.now()}`,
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
      return res.json(buildStubUploadResponse())
    }

    // Dynamic import to avoid crash if cloudinary is not installed
    const { v2: cloudinary } = await import('cloudinary')
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret })

    const result: any = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'haq/payment-proofs', resource_type: 'auto' },
        (error, uploadResult) => {
          if (error) reject(error)
          else resolve(uploadResult)
        },
      )
      stream.end(req.file!.buffer)
    })

    return res.json({ url: result.secure_url, public_id: result.public_id })
  } catch (err: any) {
    const message = String(err?.message || '')
    const looksLikeDisabledCloud = /cloud[_\s-]?name\s+is\s+disabled/i.test(message)
    const looksLikeCloudinaryConfigError = /must\s+supply\s+api_(key|secret)|invalid\s+cloud\s+name/i.test(message)

    if (looksLikeDisabledCloud || looksLikeCloudinaryConfigError) {
      console.warn(`[upload] Cloudinary misconfigured (${message}) — returning stub URL`)
      return res.json(buildStubUploadResponse())
    }

    console.error('upload error:', err)
    return res.status(500).json({ error: err.message || 'Upload failed' })
  }
})

export default router
