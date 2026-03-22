import { Router } from 'express';
import { Webhook } from 'svix';
import express from 'express';
import { supabase } from '../services/supabase.js';
const router = Router();
// Need to use raw body buffer for Svix signature verification
router.post('/clerk', express.raw({ type: 'application/json' }), async (req, res) => {
    const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;
    if (!WEBHOOK_SECRET) {
        console.error('Missing CLERK_WEBHOOK_SECRET in environment variables');
        return res.status(500).json({ error: 'Webhook secret not configured' });
    }
    const svix_id = req.headers['svix-id'];
    const svix_timestamp = req.headers['svix-timestamp'];
    const svix_signature = req.headers['svix-signature'];
    if (!svix_id || !svix_timestamp || !svix_signature) {
        return res.status(400).json({ error: 'Missing svix headers' });
    }
    const payload = req.body;
    const wh = new Webhook(WEBHOOK_SECRET);
    let evt;
    try {
        // Verify payload
        evt = wh.verify(payload, {
            'svix-id': svix_id,
            'svix-timestamp': svix_timestamp,
            'svix-signature': svix_signature,
        });
    }
    catch (err) {
        console.error('Error verifying webhook:', err);
        return res.status(400).json({ error: 'Invalid signature' });
    }
    const { id } = evt.data;
    const eventType = evt.type;
    console.log(`Webhook triggered: evt ID ${id}, type ${eventType}`);
    if (eventType === 'user.created' || eventType === 'user.updated') {
        const { id: clerk_id, email_addresses, first_name, last_name, unsafe_metadata } = evt.data;
        const primary_email = email_addresses?.[0]?.email_address || '';
        const full_name = `${first_name || ''} ${last_name || ''}`.trim();
        const role = unsafe_metadata?.role || 'builder'; // Default to builder
        const categories = unsafe_metadata?.categories || [];
        const { error } = await supabase
            .from('users')
            .upsert({
            clerk_id: clerk_id,
            email: primary_email,
            full_name: full_name,
            role: role,
            categories: categories, // Assumes we add this to the schema
            is_active: true
        }, { onConflict: 'clerk_id' });
        if (error) {
            console.error(`Error upserting user clerk_id ${clerk_id}:`, error);
            return res.status(500).json({ error: 'Database update failed' });
        }
        console.log(`Successfully synced clerk user ${clerk_id} to Supabase`);
    }
    if (eventType === 'user.deleted') {
        const { id: clerk_id } = evt.data;
        const { error } = await supabase
            .from('users')
            .delete()
            .eq('clerk_id', clerk_id);
        if (error) {
            console.error(`Error deleting user clerk_id ${clerk_id}:`, error);
            return res.status(500).json({ error: 'Database delete failed' });
        }
        console.log(`Successfully deleted clerk user ${clerk_id} from Supabase`);
    }
    return res.status(200).json({ success: true });
});
export default router;
//# sourceMappingURL=webhookRoutes.js.map