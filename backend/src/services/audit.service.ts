import { supabase } from './supabase.js'

export type AuditLogEntry = {
  actor_id?: string | null
  actor_role?: string | null
  action: string
  target_type?: string | null
  target_id?: string | null
  details?: Record<string, unknown>
  ip_address?: string | null
}

// Writes to audit_log without ever breaking primary flows.
export async function logAudit({
  actor_id,
  actor_role,
  action,
  target_type,
  target_id,
  details,
  ip_address,
}: AuditLogEntry) {
  const now = new Date().toISOString()

  try {
    const { error } = await supabase.from('audit_log').insert({
      actor_id: actor_id || null,
      actor_role: actor_role || null,
      action,
      target_type: target_type || null,
      target_id: target_id || null,
      details: details || {},
      ip_address: ip_address || null,
      created_at: now,
    })

    if (!error) return

    // Legacy schema compatibility fallback.
    await supabase.from('audit_log').insert({
      admin_id: actor_id || null,
      action_type: action,
      target_type: target_type || null,
      target_id: target_id || null,
      new_value: details || {},
      ip_address: ip_address || null,
      created_at: now,
    })
  } catch (err) {
    console.error('[audit.service] Failed to write audit log:', err)
  }
}
