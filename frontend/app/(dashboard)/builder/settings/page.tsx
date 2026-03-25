'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderSettingsPage() {
  return (
    <BuilderComingSoonPanel
      title="Builder Settings"
      description="Profile, KYC view, bank details, security sessions, and billing controls are being implemented in phased milestones."
      primaryHref="/builder/help"
      primaryLabel="Open Help & Support"
    />
  )
}
