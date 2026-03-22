import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();
const supabaseUrl = process.env.SUPABASE_URL;
// For the backend, we should ideally use the service role key to act with admin privileges
// We will use the ANON_KEY given in .env, but usually, it's safer to have SUPABASE_SERVICE_ROLE_KEY
// Assuming SUPABASE_ANON_KEY works for now based on .env
const supabaseKey = process.env.SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing Supabase URL or Key in environment variables');
}
export const supabase = createClient(supabaseUrl, supabaseKey);
//# sourceMappingURL=supabase.js.map