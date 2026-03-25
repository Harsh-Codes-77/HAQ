'use client'

import { useUser, SignOutButton } from '@clerk/nextjs'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import axios from 'axios'
import { 
  Home, FolderKanban, Users, CreditCard, ShieldAlert, Settings, LogOut, 
  Scale, FileSignature, DollarSign, UserCircle, Shield, Gavel, BarChart3,
  Receipt, LineChart, Bell, ClipboardList, Menu, X
} from 'lucide-react'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser()
  const pathname = usePathname()

  // Badges state
  const [badges, setBadges] = useState({ disputes: 0, kyc: 0 })
  const [activeOverride, setActiveOverride] = useState<string | null>(null)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)

  useEffect(() => {
    // In a real app we'd fetch actual counts here
    // For now, this just proves the UI can support badges
    setBadges({ disputes: 3, kyc: 8 })
  }, [])

  useEffect(() => {
    // Reset override once navigation completes and pathname updates
    setActiveOverride(null)
    setIsMobileSidebarOpen(false)
  }, [pathname])

  if (!isLoaded) {
    return <div className="min-h-screen bg-bg flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
  }

  const role = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string) || 'builder'
  
  // Backwards compatibility for role string
  const mappedRole = role === 'admin' ? 'super_admin' : role
  const isBuilder = mappedRole === 'builder'
  const isContractor = mappedRole === 'contractor'
  const isAdmin = ['super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'].includes(mappedRole)

  const builderLinks = [
    { name: 'Overview', href: '/builder', icon: Home },
    { name: 'My Projects', href: '/builder/projects', icon: FolderKanban },
    { name: 'Browse Contractors', href: '/builder/contractors', icon: Users },
    { name: 'Payments & Escrow', href: '/builder/payments', icon: CreditCard },
    { name: 'Disputes', href: '/builder/disputes', icon: ShieldAlert },
    { name: 'Settings', href: '/builder/settings', icon: Settings },
  ]

  const contractorLinks = [
    { name: 'Overview', href: '/contractor', icon: Home },
    { name: 'Browse Projects', href: '/contractor/projects', icon: FolderKanban },
    { name: 'My Active Projects', href: '/contractor/active-projects', icon: FileSignature },
    { name: 'Submit Milestones', href: '/contractor/milestones', icon: ShieldAlert },
    { name: 'Earnings & Payments', href: '/contractor/earnings', icon: DollarSign },
    { name: 'My Profile & KYC', href: '/contractor/profile', icon: UserCircle },
    { name: 'Settings', href: '/contractor/settings', icon: Settings },
  ]

  const adminLinks = [
    { name: 'Overview', href: '/admin/overview', icon: BarChart3 },
    { name: 'User Management', href: '/admin/users', icon: Users },
    { name: 'Project Management', href: '/admin/projects', icon: FolderKanban },
    { name: 'Escrow & Payments', href: '/admin/escrow', icon: DollarSign },
    { name: 'Dispute Resolution', href: '/admin/disputes', icon: Gavel, badgeType: 'disputes' },
    { name: 'KYC Verification', href: '/admin/kyc', icon: Shield, badgeType: 'kyc' },
    { name: 'TDS Management', href: '/admin/tds', icon: Receipt },
    { name: 'Analytics', href: '/admin/analytics', icon: LineChart },
    { name: 'Notifications', href: '/admin/notifications', icon: Bell },
    { name: 'Audit Log', href: '/admin/audit', icon: ClipboardList },
    { name: 'Settings', href: '/admin/settings', icon: Settings },
  ]

  const links = isAdmin ? adminLinks : isBuilder ? builderLinks : contractorLinks

  return (
    <div className="min-h-screen bg-bg text-text flex">
      {/* Mobile Sidebar Overlay */}
      <div 
        className={`md:hidden fixed inset-0 bg-bg/80 backdrop-blur-sm z-30 transition-opacity duration-300 ${
          isMobileSidebarOpen ? 'opacity-100 visible' : 'opacity-0 invisible'
        }`}
        onClick={() => setIsMobileSidebarOpen(false)}
      />

      {/* Sidebar */}
      <aside className={`w-64 border-r border-border/50 bg-surface flex flex-col fixed inset-y-0 left-0 z-40 transform transition-transform duration-300 md:translate-x-0 ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-20 flex items-center px-6 border-b border-border/50">
          <Link href="/" className="flex items-center gap-2 group">
            <Scale className="w-6 h-6 text-primary group-hover:scale-110 transition-transform" />
            <span className="font-syne font-bold text-xl text-primary tracking-tight">HAQ</span>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto py-6 px-4 space-y-1 relative">
          <div className="text-xs font-syne font-semibold text-muted mb-4 uppercase tracking-wider px-2">
            {isAdmin ? 'Admin Menu' : isBuilder ? 'Builder Menu' : 'Contractor Menu'}
          </div>
          {links.map((link) => {
            const Icon = link.icon
            const isPathActive = pathname === link.href || pathname.startsWith(link.href + '/')
            const isOverrideActive = activeOverride === link.href || (activeOverride && activeOverride.startsWith(link.href + '/'))
            const isActive = activeOverride ? isOverrideActive : isPathActive
            
            const badgeCount = (link as any).badgeType ? badges[(link as any).badgeType as keyof typeof badges] : 0
            
            return (
              <Link
                key={link.name}
                href={link.href}
                onClick={() => setActiveOverride(link.href)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive 
                    ? 'bg-primary/10 text-primary border border-primary/20' 
                    : 'text-muted hover:text-text hover:bg-card border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : ''}`} />
                  {link.name}
                </div>
                {badgeCount > 0 && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    (link as any).badgeType === 'disputes' ? 'bg-red/20 text-red' : 'bg-primary/20 text-primary'
                  }`}>
                    {badgeCount}
                  </span>
                )}
              </Link>
            )
          })}
        </div>

        <div className="p-4 border-t border-border/50">
          <div className="mb-4 px-2 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-card border border-border overflow-hidden">
                <img src={user?.imageUrl} alt="Profile" className="w-full h-full object-cover" />
            </div>
            <div>
              <p className="text-sm font-medium text-text truncate max-w-[120px]">{user?.fullName}</p>
              <p className="text-xs text-muted capitalize">{role}</p>
            </div>
          </div>
          <SignOutButton>
            <button className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red/80 hover:text-red hover:bg-red/10 transition-colors">
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </SignOutButton>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 w-full flex flex-col min-h-screen">
        {/* Top Header Mobile (Hidden on Desktop) */}
        <div className="md:hidden sticky top-0 bg-surface/80 backdrop-blur-md border-b border-border/50 h-16 flex items-center justify-between px-4 z-20">
          <div className="flex items-center gap-2">
            <Scale className="w-6 h-6 text-primary" />
            <span className="font-syne font-bold text-lg text-primary tracking-tight">HAQ</span>
          </div>
          <button 
            onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            className="p-2 text-text hover:text-primary transition-colors focus:outline-none"
            aria-label="Toggle Sidebar"
          >
            {isMobileSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
        
        <div className="max-w-6xl mx-auto p-4 md:p-8 relative flex-1 w-full flex flex-col">
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[100px] pointer-events-none -z-10" />
          {children}
        </div>
      </main>
    </div>
  )
}
