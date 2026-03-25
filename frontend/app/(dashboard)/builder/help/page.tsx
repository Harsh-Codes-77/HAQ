'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderHelpPage() {
  return (
    <BuilderComingSoonPanel
      title="Help & Support"
      description="Knowledge base, support ticketing, and escalation workflows are queued for this module with responsive mobile-first UX."
      primaryHref="/builder/disputes"
      primaryLabel="Open Disputes Center"
    />
  )
}
