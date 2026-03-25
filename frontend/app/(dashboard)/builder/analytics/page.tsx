'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderAnalyticsPage() {
  return (
    <BuilderComingSoonPanel
      title="Analytics"
      description="Spend trends, milestone on-time metrics, and contractor performance reports with exports are being wired to builder analytics APIs."
      primaryHref="/builder/payments"
      primaryLabel="Open Payments & Escrow"
    />
  )
}
