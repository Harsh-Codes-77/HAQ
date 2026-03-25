'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderReviewsPage() {
  return (
    <BuilderComingSoonPanel
      title="Reviews Given"
      description="Contractor review history, pending reviews, and edit windows are being shipped with complete workflow controls."
      primaryHref="/builder/my-contractors"
      primaryLabel="View My Contractors"
    />
  )
}
