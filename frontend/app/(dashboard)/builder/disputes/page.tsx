'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderDisputesPage() {
  return (
    <BuilderComingSoonPanel
      title="Disputes Center"
      description="Dispute timeline, evidence threads, and response workflows are in active delivery with real-time status updates."
      primaryHref="/builder/projects"
      primaryLabel="Open Project List"
    />
  )
}
