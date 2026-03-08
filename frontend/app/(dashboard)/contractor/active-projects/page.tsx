'use client'

import { Construction } from 'lucide-react'

export default function ContractorActiveProjectsPage() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center space-y-6">
      <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
        <Construction className="w-10 h-10 text-primary" />
      </div>
      <div className="space-y-2">
        <h1 className="font-syne font-bold text-3xl text-text">My Active Projects</h1>
        <p className="text-muted max-w-md mx-auto">
          This feature is currently under construction. Soon you will be able to view and manage your active project assignments here.
        </p>
      </div>
    </div>
  )
}
