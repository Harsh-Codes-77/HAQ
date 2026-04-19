import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import helmet from 'helmet'
import dotenv from 'dotenv'

dotenv.config()

const app = express()

const configuredOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean)

const localOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000']
const allowedOrigins = Array.from(new Set([...configuredOrigins, ...localOrigins]))
const allowAllOrigins = process.env.NODE_ENV === 'production' && configuredOrigins.length === 0

// Middleware
app.use(helmet())
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true)

    const normalizedOrigin = origin.replace(/\/$/, '')
    if (allowedOrigins.includes(normalizedOrigin) || allowAllOrigins) {
      return callback(null, true)
    }

    console.warn(`CORS blocked request from origin: ${origin}`)
    return callback(new Error('Not allowed by CORS'))
  },
  credentials: true,
}))
app.use(morgan('dev'))

// Simple request logger to help debug network errors
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.originalUrl}`)
  next()
})

import webhookRoutes from './routes/webhookRoutes.js'
import userRoutes from './routes/userRoutes.js'
import adminRoutes from './routes/adminRoutes.js'
import builderRoutes from './routes/builderRoutes.js'
import projectRoutes from './routes/project.routes.js'
import milestoneRoutes from './routes/milestone.routes.js'
import paymentRoutes from './routes/payment.routes.js'
import landingRoutes from './routes/landing.routes.js'
import contractorRoutes from './routes/contractor.routes.js'
import analyticsRoutes from './routes/analytics.routes.js'
import uploadRoutes from './routes/upload.routes.js'
import disputeRoutes from './routes/dispute.routes.js'
import notificationRoutes from './routes/notification.routes.js'
import settingsRoutes, { utilsRoutes } from './routes/settings.routes.js'
import contractorDashboardRoutes from './routes/contractor-dashboard.routes.js'
import bidRoutes from './routes/bid.routes.js'
import tdsRoutes from './routes/tds.routes.js'
import { expireOverdueBids } from './services/bid-expiry.service.js'


// Parse JSON config EXCEPT for the webhooks route which needs raw parsing
app.use((req, res, next) => {
  if (req.originalUrl === '/api/webhooks/clerk') {
    next()
  } else {
    express.json()(req, res, next)
  }
})

// Routes
app.use('/api/webhooks', webhookRoutes)
app.use('/api/users', userRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api', projectRoutes)
app.use('/api', milestoneRoutes)
app.use('/api', paymentRoutes)
app.use('/api', landingRoutes)
app.use('/api/disputes', disputeRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/settings', settingsRoutes)
app.use('/api/utils', utilsRoutes)
app.use('/api', builderRoutes)
app.use('/api', contractorRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/uploads', uploadRoutes)
app.use('/api/contractor', contractorDashboardRoutes)
app.use('/api/bids', bidRoutes)
app.use('/api/tds', tdsRoutes)


app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'HAQ API is running smoothly' })
})

// Global Error Handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('------- GLOBAL ERROR HANDLER -------')
  console.error('Time:', new Date().toISOString())
  console.error('URL:', req.originalUrl)
  console.error('Method:', req.method)
  console.error('Error:', err.message || err)
  if (err.stack) console.error('Stack:', err.stack)
  console.error('------------------------------------')

  const status = err.status || err.statusCode || 500
  res.status(status).json({
    error: err.message || 'Internal Server Error',
    code: err.code || 'UNKNOWN_ERROR'
  })
})

// Run bid expiry check every hour
setInterval(async () => {
  try {
    await expireOverdueBids()
    console.log('[BID] Expiry check completed')
  } catch (err) {
    console.error('[BID] Expiry check failed:', err)
  }
}, 60 * 60 * 1000)

// Also run once on startup
void expireOverdueBids().catch((err) => {
  console.error('[BID] Initial expiry check failed:', err)
})

// Start server
const PORT = Number(process.env.PORT) || 5000
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running on http://localhost:${PORT} and accepting all connections`)
})
