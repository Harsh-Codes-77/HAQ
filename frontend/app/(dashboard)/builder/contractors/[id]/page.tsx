'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderContractorProfilePage() {
  return (
    <BuilderComingSoonPanel
      title="Contractor Profile"
      description="Detailed work history, verification docs, review analytics, and invite workflow are being connected with production APIs."
      primaryHref="/builder/contractors"
      primaryLabel="Back to Contractors"
    />
  )
}
