'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderNotificationsPage() {
  return (
    <BuilderComingSoonPanel
      title="Notifications"
      description="Real-time milestone, payment, and dispute notifications with category filters and preferences are being connected now."
      primaryHref="/builder"
      primaryLabel="Back to Overview"
    />
  )
}
