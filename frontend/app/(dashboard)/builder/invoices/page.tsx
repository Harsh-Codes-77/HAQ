'use client'

import BuilderComingSoonPanel from '@/components/dashboard/BuilderComingSoonPanel'

export default function BuilderInvoicesPage() {
  return (
    <BuilderComingSoonPanel
      title="Invoices & TDS"
      description="Consolidated invoice center, TDS certificates, escrow statements, and downloadable document bundles are under rollout."
      primaryHref="/builder/payments"
      primaryLabel="Go to Payments"
    />
  )
}
