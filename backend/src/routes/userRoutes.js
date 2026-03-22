import { Router } from 'express';
import { supabase } from '../services/supabase.js';
const router = Router();
// Middleware to mock auth checks. In reality, you'd use Clerk SDK's `requireAuth()`
// but our Express app currently doesn't have the full Clerk middleware attached.
// We'll pass `Authorization` header from the frontend bearing the clerk_id or token.
const requireClerkId = (req, res, next) => {
    const clerkId = req.headers['authorization']?.split(' ')[1]; // Bearer <clerk_id>
    if (!clerkId) {
        return res.status(401).json({ error: 'Unauthorized: Missing Clerk ID' });
    }
    req.clerkId = clerkId;
    next();
};
// GET /api/users/me
// Fetch the current user's profile from Supabase
router.get('/me', requireClerkId, async (req, res) => {
    const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('clerk_id', req.clerkId)
        .single();
    if (error || !data) {
        return res.status(404).json({ error: 'User not found in database. Still syncing?' });
    }
    return res.status(200).json(data);
});
// PUT /api/users/categories
// Update only the categories array for the currently authenticated user
router.put('/categories', requireClerkId, async (req, res) => {
    const { categories } = req.body;
    if (!Array.isArray(categories)) {
        return res.status(400).json({ error: 'Categories must be an array of strings' });
    }
    const { data, error } = await supabase
        .from('users')
        .update({ categories })
        .eq('clerk_id', req.clerkId)
        .select();
    if (error || !data || data.length === 0) {
        console.error('Failed to update categories:', error);
        return res.status(500).json({ error: 'Failed to update categories in database' });
    }
    return res.status(200).json({ success: true, user: data[0] });
});
export default router;
//# sourceMappingURL=userRoutes.js.map