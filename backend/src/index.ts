import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import helmet from 'helmet'
import dotenv from 'dotenv'

dotenv.config()

const app = express()

// Middleware
app.use(helmet())
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }))
app.use(morgan('dev'))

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
app.use('/api', builderRoutes)
app.use('/api', contractorRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/uploads', uploadRoutes)

// Health check
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'HAQ API is running smoothly' })
})

// Start server
const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`)
})
