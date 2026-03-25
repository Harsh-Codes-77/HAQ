'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderContractorsPage() {
  return (
    <BuilderComingSoonPanel
      title="Browse Contractors"
      description="Verified contractor discovery with advanced filters, ratings, certifications, and project invite actions is being deployed in milestones."
      primaryHref="/builder/projects/new"
      primaryLabel="Create Project for Invites"
    />
  )
}
