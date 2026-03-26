import { supabase } from './supabase.js'

export const getDbUserId = async (clerkId: string): Promise<string | null> => {
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .eq('clerk_id', clerkId)
    .single()

  if (error || !data?.id) return null
  return data.id
}
