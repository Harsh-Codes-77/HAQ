import { supabase } from './supabase.js'

const toNormalizedArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return []
  return value.map((item) => String(item || '').trim()).filter(Boolean)
}

const parseMinRating = (value: unknown): number | null => {
  if (value === undefined || value === null || value === '' || value === 'any') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export async function notifyMatchingContractors(projectId: string, builderUser: any): Promise<number> {
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, title, project_type, city, state, total_amount, requirements, bidding_enabled, bid_deadline, minimum_bid_amount')
    .eq('id', projectId)
    .single()

  if (projectError || !project) return 0

  if (project.bidding_enabled === false) return 0

  const requirements = (project.requirements as Record<string, unknown> | null) || {}

  const { data: allContractors, error: contractorsError } = await supabase
    .from('users')
    .select('id, specializations, city, state, rating')
    .eq('role', 'contractor')
    .eq('is_active', true)
    .eq('available_for_work', true)

  if (contractorsError || !allContractors || allContractors.length === 0) return 0

  const desiredSpecializations = toNormalizedArray(requirements.specializations)
  const minRating = parseMinRating(requirements.min_rating)
  const projectCity = String(project.city || '').toLowerCase().trim()
  const projectState = String(project.state || '').toLowerCase().trim()

  let matched = allContractors.filter((contractor: any) => {
    const contractorCity = String(contractor.city || '').toLowerCase().trim()
    const contractorState = String(contractor.state || '').toLowerCase().trim()
    const cityMatch =
      !projectCity ||
      contractorCity.includes(projectCity) ||
      (projectState ? contractorState.includes(projectState) : false)

    const contractorSpecs = toNormalizedArray(contractor.specializations)
    const specMatch =
      desiredSpecializations.length === 0 ||
      desiredSpecializations.some((spec) => contractorSpecs.includes(spec))

    const contractorRating = Number(contractor.rating || 0)
    const ratingMatch = minRating === null || contractorRating >= minRating

    return cityMatch && specMatch && ratingMatch
  })

  if (matched.length < 5) {
    const extras = allContractors
      .filter((contractor: any) => !matched.find((m) => m.id === contractor.id))
      .filter((contractor: any) => {
        if (!projectState) return true
        return String(contractor.state || '').toLowerCase().includes(projectState)
      })
      .slice(0, Math.max(0, 20 - matched.length))

    matched = [...matched, ...extras]
  }

  if (matched.length === 0) return 0

  const budget = Number(project.total_amount || 0)
  const minBid = Number(project.minimum_bid_amount || 0)
  const hasMinBid = minBid > 0
  const deadlineLabel = project.bid_deadline
    ? new Date(project.bid_deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : null

  const notificationRows = matched.map((contractor: any) => ({
    user_id: contractor.id,
    title: 'DROITS: New Project Available - Bid Now',
    message: `"${project.title}" in ${project.city}. Budget: Rs ${budget.toLocaleString('en-IN')}.${
      hasMinBid ? ` Minimum bid: Rs ${minBid.toLocaleString('en-IN')}.` : ''
    } ${deadlineLabel ? `Bidding closes on ${deadlineLabel}.` : 'Open bidding with no deadline.'} Submit your best bid on DROITS.`,
    type: 'system' as const,
    action_url: `/contractor/browse/${project.id}`,
  }))

  const { data: insertedNotifications, error: notificationError } = await supabase
    .from('notifications')
    .insert(notificationRows)
    .select('id, user_id')

  if (notificationError || !insertedNotifications) return 0

  const trackingRows = insertedNotifications.map((notification) => ({
    project_id: projectId,
    contractor_id: notification.user_id,
    notification_id: notification.id,
  }))

  await supabase
    .from('bid_notifications')
    .upsert(trackingRows, { onConflict: 'project_id,contractor_id' })

  if (builderUser?.id) {
    console.log(`[BID][DROITS] Builder ${builderUser.id} notified ${matched.length} contractors for ${projectId}`)
  }

  return matched.length
}
