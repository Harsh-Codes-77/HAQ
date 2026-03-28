import { Router, type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'

const router = Router()
type AuthedRequest = Request & { clerkUserId?: string }

const getAuth = (req: Request) => ({ userId: req.headers.authorization?.split(' ')[1] || null })
const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  req.clerkUserId = userId
  next()
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    if (allowed.includes(file.mimetype)) cb(null, true)
    else cb(new Error('Invalid file type. Only JPEG, PNG, WebP, and PDF are allowed.'))
  },
})

// POST /api/uploads/payment-proof
// Uses Cloudinary if env vars are set, otherwise returns a local stub URL
router.post('/payment-proof', requireAuth, upload.single('file'), async (req: AuthedRequest, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' })

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME
    const apiKey = process.env.CLOUDINARY_API_KEY
    const apiSecret = process.env.CLOUDINARY_API_SECRET

    // If Cloudinary is not configured, return a stub (development mode)
    if (!cloudName || !apiKey || !apiSecret) {
      console.warn('[upload] Cloudinary not configured — returning stub URL')
      return res.json({
        url: `https://via.placeholder.com/800x600.png?text=Payment+Proof+${Date.now()}`,
        public_id: `stub_${Date.now()}`,
      })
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
    console.error('upload error:', err)
    return res.status(500).json({ error: err.message || 'Upload failed' })
  }
})

export default router
