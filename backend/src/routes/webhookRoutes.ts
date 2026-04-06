import { Router } from 'express'
import { Webhook } from 'svix'
import { WebhookEvent } from '@clerk/clerk-sdk-node'
import express from 'express'
import { supabase } from '../services/supabase.js'
import { sendWelcomeEmail, sendLoginAlertEmail, sendCustomOTPEmail } from '../services/emailService.js'

const router = Router()

const normalizeRole = (rawRole?: unknown) => {
  if (typeof rawRole !== 'string') return null
  const role = rawRole.toLowerCase()
  if (role === 'builder' || role === 'contractor' || role === 'admin') return role
  if (role === 'super_admin' || role === 'kyc_reviewer' || role === 'finance' || role === 'dispute_admin') return 'admin'
  return null
}

// Need to use raw body buffer for Svix signature verification
router.post('/clerk', express.raw({ type: 'application/json' }), async (req, res) => {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET

  if (!WEBHOOK_SECRET) {
    console.error('Missing CLERK_WEBHOOK_SECRET in environment variables')
    return res.status(500).json({ error: 'Webhook secret not configured' })
  }

  const svix_id = req.headers['svix-id'] as string
  const svix_timestamp = req.headers['svix-timestamp'] as string
  const svix_signature = req.headers['svix-signature'] as string

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return res.status(400).json({ error: 'Missing svix headers' })
  }

  const payload = req.body
  const wh = new Webhook(WEBHOOK_SECRET)
  let evt: WebhookEvent

  try {
    // Verify payload
    evt = wh.verify(payload, {
      'svix-id': svix_id,
      'svix-timestamp': svix_timestamp,
      'svix-signature': svix_signature,
    }) as WebhookEvent
  } catch (err) {
    console.error('Error verifying webhook:', err)
    return res.status(400).json({ error: 'Invalid signature' })
  }

  const { id } = evt.data
  const eventType = evt.type

  console.log(`Webhook triggered: evt ID ${id}, type ${eventType}`)

  if (eventType === 'user.created' || eventType === 'user.updated') {
    const { id: clerk_id, email_addresses, first_name, last_name, unsafe_metadata } = evt.data
    const primary_email = (email_addresses as any[])?.[0]?.email_address || ''
    const full_name = `${first_name || ''} ${last_name || ''}`.trim()

    const role = normalizeRole(unsafe_metadata?.role)
    const categories = (unsafe_metadata?.categories as string[]) || []

    const upsertPayload: Record<string, unknown> = {
      clerk_id: clerk_id,
      email: primary_email,
      full_name: full_name,
      categories: categories, // Assumes we add this to the schema
      is_active: true,
    }
    if (role) {
      upsertPayload.role = role
    }

    const { error } = await supabase
      .from('users')
      .upsert(upsertPayload, { onConflict: 'clerk_id' })

    if (error) {
       console.error(`Error upserting user clerk_id ${clerk_id}:`, error)
       return res.status(500).json({ error: 'Database update failed' })
    }
    
    // Only send welcome email on creation, not update
    if (eventType === 'user.created' && primary_email) {
       await sendWelcomeEmail(primary_email, full_name || 'there');
    }

    console.log(`Successfully synced clerk user ${clerk_id} to Supabase`)
  }

  if (eventType === 'user.deleted') {
      const { id: clerk_id } = evt.data
      
      const { error } = await supabase
        .from('users')
        .delete()
        .eq('clerk_id', clerk_id)

      if (error) {
         console.error(`Error deleting user clerk_id ${clerk_id}:`, error)
         return res.status(500).json({ error: 'Database delete failed' })
      }
      
      console.log(`Successfully deleted clerk user ${clerk_id} from Supabase`)
  }

  if (eventType === 'session.created') {
      const { user_id } = evt.data
      
      // Fetch user email by joining users table
      const { data: user, error } = await supabase
        .from('users')
        .select('email, full_name, unsubscribed_from_alerts')
        .eq('clerk_id', user_id)
        .single()
        
      if (user && !user.unsubscribed_from_alerts && user.email) {
          await sendLoginAlertEmail(user.email, user.full_name || 'there', {})
      }
  }

  // Handle custom email delivery for OTP (requires Clerk dashboard configuration)
  if (eventType === 'email.created') {
      const { to_email_address, subject, body } = evt.data as any;
      if (subject && subject.includes('verification code') && body) {
          // Extract OTP via regex if body is plain text or standard clerk text
          const match = body.match(/\\b\\d{6}\\b/); 
          if (match) {
             await sendCustomOTPEmail(to_email_address, match[0]);
          }
      }
  }

  return res.status(200).json({ success: true })
})

export default router
