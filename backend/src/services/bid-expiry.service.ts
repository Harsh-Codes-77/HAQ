import { supabase } from './supabase.js'

export async function expireOverdueBids() {
  const now = new Date().toISOString()

  const { data: expiredProjects, error: projectError } = await supabase
    .from('projects')
    .select('id, title, builder_id')
    .eq('status', 'open')
    .is('bidding_closed_at', null)
    .not('bid_deadline', 'is', null)
    .lt('bid_deadline', now)

  if (projectError) {
    throw projectError
  }

  if (!expiredProjects || expiredProjects.length === 0) return

  for (const project of expiredProjects) {
    const { data: expiredBids, error: expireBidsError } = await supabase
      .from('project_bids')
      .update({ status: 'expired', updated_at: now })
      .eq('project_id', project.id)
      .eq('status', 'active')
      .select('contractor_id')

    if (expireBidsError) {
      console.error(`[BID] Failed to expire bids for project ${project.id}:`, expireBidsError)
      continue
    }

    await supabase
      .from('projects')
      .update({ bidding_closed_at: now, updated_at: now })
      .eq('id', project.id)
      .eq('status', 'open')

    const receivedCount = expiredBids?.length || 0

    await supabase.from('notifications').insert({
      user_id: project.builder_id,
      title: '⏰ Bidding Closed — Review Your Bids',
      message: `Bidding has closed for "${project.title}". ${receivedCount} bids were received. Review and select the best contractor.`,
      type: 'system',
      action_url: `/builder/projects/${project.id}?tab=bids`,
    })

    if (expiredBids && expiredBids.length > 0) {
      await supabase.from('notifications').insert(
        expiredBids.map((bid: { contractor_id: string }) => ({
          user_id: bid.contractor_id,
          title: 'Bid Deadline Passed',
          message: `The bid deadline for "${project.title}" has passed. The builder will select a contractor soon.`,
          type: 'system' as const,
          action_url: '/contractor/bids',
        })),
      )
    }
  }
}
