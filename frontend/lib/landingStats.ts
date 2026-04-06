export type LandingStats = {
  total_escrow_processed: number
  verified_contractors: number
  milestone_success_rate: number
  max_dispute_days: number
  disputes_resolved: number
}

const fallbackStats: LandingStats = {
  total_escrow_processed: 245000000,
  verified_contractors: 500,
  milestone_success_rate: 98,
  max_dispute_days: 7,
  disputes_resolved: 1200,
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

export async function fetchLandingStats(signal?: AbortSignal): Promise<LandingStats> {
  try {
    const res = await fetch(`${resolveApiBase()}/landing/stats`, {
      method: 'GET',
      cache: 'no-store',
      signal,
    })

    if (!res.ok) return fallbackStats

    const data = (await res.json()) as Partial<LandingStats>

    return {
      total_escrow_processed: Number(data.total_escrow_processed || fallbackStats.total_escrow_processed),
      verified_contractors: Number(data.verified_contractors || fallbackStats.verified_contractors),
      milestone_success_rate: Number(data.milestone_success_rate || fallbackStats.milestone_success_rate),
      max_dispute_days: Number(data.max_dispute_days || fallbackStats.max_dispute_days),
      disputes_resolved: Number(data.disputes_resolved || fallbackStats.disputes_resolved),
    }
  } catch {
    return fallbackStats
  }
}

export { fallbackStats as defaultLandingStats }
