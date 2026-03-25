'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderProjectsPage() {
  return (
    <BuilderComingSoonPanel
      title="My Projects"
      description="Project list is being upgraded to full card/table view with filters, quick actions, and escrow-aware status workflows."
      primaryHref="/builder/projects/new"
      primaryLabel="Post New Project"
    />
  )
}
