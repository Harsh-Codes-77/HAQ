import { supabase } from './supabase.js'

/**
 * Helper to log admin actions to the tamper-proof audit_log table.
 */
export const logAdminAction = async ({
  adminId,
  actionType,
  targetType,
  targetId,
  oldValue,
  newValue,
  ipAddress,
  userAgent,
  notes
}: {
  adminId?: string | null
  actionType: string
  targetType?: 'user' | 'project' | 'dispute' | 'transaction' | 'settings' | 'kyc'
  targetId?: string
  oldValue?: any
  newValue?: any
  ipAddress?: string
  userAgent?: string
  notes?: string
}) => {
  try {
    await supabase.from('audit_log').insert({
      admin_id: adminId || null,
      action_type: actionType,
      target_type: targetType,
      target_id: targetId,
      old_value: oldValue || null,
      new_value: newValue || null,
      ip_address: ipAddress || null,
      user_agent: userAgent || null,
      notes: notes || null
    })
  } catch (error) {
    console.error('[auditLogger] Failed to write to audit_log:', error)
  }
}
