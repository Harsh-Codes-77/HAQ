'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderProjectDetailPage() {
  return (
    <BuilderComingSoonPanel
      title="Project Detail"
      description="Milestone-by-milestone review, payment release with OTP, documents, messages, and dispute workflow are being integrated in this module."
      primaryHref="/builder/projects"
      primaryLabel="Back to My Projects"
    />
  )
}
