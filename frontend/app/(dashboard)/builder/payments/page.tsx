'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderPaymentsPage() {
  return (
    <BuilderComingSoonPanel
      title="Payments & Escrow"
      description="Master escrow portfolio, transaction ledger, TDS records, and fund/top-up flows are being integrated with OTP-secured actions."
      primaryHref="/builder/projects"
      primaryLabel="Open My Projects"
    />
  )
}
