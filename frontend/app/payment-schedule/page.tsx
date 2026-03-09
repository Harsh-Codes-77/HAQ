import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export default function PaymentSchedulePage() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
      <h1 className="text-4xl font-syne font-bold text-text mb-4">Payment Schedule</h1>
      <p className="text-muted max-w-xl mx-auto mb-8">
        Understand how project milestones are defined and how payments are released systematically.
      </p>
      <Link href="/" className="inline-flex items-center gap-2 text-primary hover:text-primary-dark transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </Link>
    </div>
  )
}
