'use client'

import { useRef, useEffect } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { Shield, Percent, Receipt, Globe, Server, Lock } from 'lucide-react'

export default function AdminSettingsPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()
  const router = useRouter()

  const role = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string)

  useEffect(() => {
    if (role && role !== 'admin') router.replace('/builder')
  }, [role, router])

  useGSAP(() => {
    gsap.from('.settings-card', {
      y: 30, opacity: 0, duration: 0.5, stagger: 0.1,
      ease: 'power3.out', delay: 0.1
    })
  }, { scope: containerRef })

  const configItems = [
    {
      icon: Percent,
      label: 'Platform Fee',
      value: '2.5%',
      description: 'Commission charged on each milestone release',
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      icon: Receipt,
      label: 'TDS Rate (Individual)',
      value: '1%',
      description: 'Tax deducted at source for individual contractors',
      color: 'text-green',
      bg: 'bg-green/10',
    },
    {
      icon: Receipt,
      label: 'TDS Rate (Company)',
      value: '2%',
      description: 'Tax deducted at source for company contractors',
      color: 'text-green',
      bg: 'bg-green/10',
    },
    {
      icon: Globe,
      label: 'Frontend URL',
      value: process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || 'http://localhost:3000',
      description: 'The public URL of the HAQ frontend application',
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      icon: Server,
      label: 'API URL',
      value: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000',
      description: 'Backend API server URL',
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      icon: Lock,
      label: 'Payment Gateway',
      value: 'Razorpay (Test Mode)',
      description: 'Payment processing through Razorpay payment gateway',
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
  ]

  return (
    <div ref={containerRef} className="space-y-8">
      {/* Header */}
      <div className="border-b border-border/50 pb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-8 h-8 rounded-full bg-red/10 flex items-center justify-center">
            <Shield className="w-4 h-4 text-red" />
          </div>
          <span className="text-xs font-mono font-semibold text-red uppercase tracking-widest">Admin Panel</span>
        </div>
        <h1 className="font-syne font-bold text-3xl text-text">Platform Settings</h1>
        <p className="text-muted text-sm mt-1">View current platform configuration. These values are set via environment variables.</p>
      </div>

      {/* Config Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {configItems.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="settings-card bg-surface border border-border/60 rounded-2xl p-5 shadow-sm hover:border-primary/20 transition-colors">
              <div className="flex items-start gap-4">
                <div className={`w-11 h-11 rounded-xl ${item.bg} flex items-center justify-center flex-shrink-0`}>
                  <Icon className={`w-5 h-5 ${item.color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted font-mono uppercase tracking-wider">{item.label}</p>
                  <p className="font-syne font-bold text-lg text-text mt-0.5 truncate">{item.value}</p>
                  <p className="text-xs text-muted mt-1">{item.description}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Info Notice */}
      <div className="bg-card border border-border/50 rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
            <Shield className="w-4 h-4 text-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold text-text">Configuration is managed via environment variables</p>
            <p className="text-xs text-muted mt-1">
              To update platform fees, TDS rates, or other configuration values, modify the backend <code className="text-primary/80 bg-primary/5 px-1 rounded">.env</code> file and restart the server.
              Contact the development team for changes.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
