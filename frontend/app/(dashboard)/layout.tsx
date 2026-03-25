'use client'

import { useUser, SignOutButton } from '@clerk/nextjs'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMemo, useState } from 'react'
import { 
  Home, FolderKanban, Users, CreditCard, ShieldAlert, Settings, LogOut,
  Scale, FileSignature, DollarSign, UserCircle, Shield, Gavel, BarChart3,
  Receipt, LineChart, Bell, ClipboardList, Menu, X, PlusCircle,
  Search, FileText, Star, HelpCircle, ChevronDown
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Image from 'next/image'
import { useDashboardStore } from '@/lib/dashboardStore'

type BadgeType = 'disputes' | 'kyc'

type NavLink = {
  name: string
  href: string
  icon: LucideIcon
  badgeType?: BadgeType
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser()
  const pathname = usePathname()

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const badges = { disputes: 3, kyc: 8 }
  const { unreadNotifications, openDisputes, myProjectsCount } = useDashboardStore()

  const role = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string) || 'builder'
  
  // Backwards compatibility for role string
  const mappedRole = role === 'admin' ? 'super_admin' : role
  const isBuilder = mappedRole === 'builder'
  const isAdmin = ['super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'].includes(mappedRole)

  const builderPrimaryLinks: NavLink[] = [
    { name: 'Overview', href: '/builder', icon: Home },
    { name: 'My Projects', href: '/builder/projects', icon: FolderKanban },
    { name: 'Browse Contractors', href: '/builder/contractors', icon: Search },
    { name: 'My Contractors', href: '/builder/my-contractors', icon: Users },
  ]

  const builderFinancialLinks: NavLink[] = [
    { name: 'Payments & Escrow', href: '/builder/payments', icon: CreditCard },
    { name: 'Analytics', href: '/builder/analytics', icon: LineChart },
    { name: 'Invoices & TDS', href: '/builder/invoices', icon: FileText },
  ]

  const builderSupportLinks: NavLink[] = [
    { name: 'Disputes', href: '/builder/disputes', icon: ShieldAlert },
    { name: 'Notifications', href: '/builder/notifications', icon: Bell },
    { name: 'Reviews Given', href: '/builder/reviews', icon: Star },
    { name: 'Settings', href: '/builder/settings', icon: Settings },
    { name: 'Help & Support', href: '/builder/help', icon: HelpCircle },
  ]

  const contractorLinks: NavLink[] = [
    { name: 'Overview', href: '/contractor', icon: Home },
    { name: 'Browse Projects', href: '/contractor/projects', icon: FolderKanban },
    { name: 'My Active Projects', href: '/contractor/active-projects', icon: FileSignature },
    { name: 'Submit Milestones', href: '/contractor/milestones', icon: ShieldAlert },
    { name: 'Earnings & Payments', href: '/contractor/earnings', icon: DollarSign },
    { name: 'My Profile & KYC', href: '/contractor/profile', icon: UserCircle },
    { name: 'Settings', href: '/contractor/settings', icon: Settings },
  ]

  const adminLinks: NavLink[] = [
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

  const links = isAdmin ? adminLinks : isBuilder ? [...builderPrimaryLinks, ...builderFinancialLinks, ...builderSupportLinks] : contractorLinks

  const pageMeta = useMemo(() => {
    const map: Record<string, { title: string; subtitle: string }> = {
      '/builder': { title: 'Overview', subtitle: 'Live metrics and project actions' },
      '/builder/projects': { title: 'My Projects', subtitle: 'Manage milestones, escrow, and delivery' },
      '/builder/projects/new': { title: 'Post New Project', subtitle: 'Create project and define milestones' },
      '/builder/contractors': { title: 'Browse Contractors', subtitle: 'Find and invite verified contractors' },
      '/builder/my-contractors': { title: 'My Contractors', subtitle: 'Contractors you have worked with' },
      '/builder/payments': { title: 'Payments & Escrow', subtitle: 'Track funds, releases, and balances' },
      '/builder/analytics': { title: 'Analytics', subtitle: 'Spending and project performance insights' },
      '/builder/invoices': { title: 'Invoices & TDS', subtitle: 'Download invoices and tax records' },
      '/builder/disputes': { title: 'Disputes', subtitle: 'Resolve project conflicts and track progress' },
      '/builder/notifications': { title: 'Notifications', subtitle: 'Milestones, disputes, and system alerts' },
      '/builder/reviews': { title: 'Reviews Given', subtitle: 'Your contractor feedback history' },
      '/builder/settings': { title: 'Settings', subtitle: 'Manage profile, security, and billing preferences' },
      '/builder/help': { title: 'Help & Support', subtitle: 'Guides, FAQs, and contact support' },
    }

    for (const key of Object.keys(map)) {
      if (pathname === key || pathname.startsWith(`${key}/`)) return map[key]
    }

    return { title: isAdmin ? 'Admin Dashboard' : isBuilder ? 'Builder Dashboard' : 'Contractor Dashboard', subtitle: 'Workspace' }
  }, [pathname, isAdmin, isBuilder])

  const breadcrumb = useMemo(() => {
    const segments = pathname.split('/').filter(Boolean)
    const crumbs = segments.map((segment, index) => {
      const href = `/${segments.slice(0, index + 1).join('/')}`
      const title = segment.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      return { href, title }
    })
    return crumbs
  }, [pathname])

  if (!isLoaded) {
    return <div className="min-h-screen bg-bg flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
  }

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
          {isBuilder ? (
            <>
              <p className="text-[10px] font-syne font-semibold text-muted mb-3 uppercase tracking-[0.2em] px-2">Builder Menu</p>

              {builderPrimaryLinks.map((link) => {
                const Icon = link.icon
                const isPathActive = pathname === link.href || pathname.startsWith(link.href + '/')
                const badgeCount = link.href === '/builder/projects' ? myProjectsCount : 0

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setIsMobileSidebarOpen(false)}
                    className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all border ${
                      isPathActive
                        ? 'text-primary border-primary/40 bg-primary/10 shadow-[inset_2px_0_0_0_#F5A623]'
                        : 'text-muted border-transparent hover:text-text hover:bg-card'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isPathActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </span>
                    {badgeCount > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-primary/20 text-primary">{badgeCount}</span>
                    )}
                  </Link>
                )
              })}

              <Link
                href="/builder/projects/new"
                onClick={() => setIsMobileSidebarOpen(false)}
                className="mt-2 mb-5 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold bg-primary text-bg hover:bg-primary-dark transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                Post New Project
              </Link>

              <p className="text-[10px] font-syne font-semibold text-muted mb-3 uppercase tracking-[0.2em] px-2">Financials</p>
              {builderFinancialLinks.map((link) => {
                const Icon = link.icon
                const isPathActive = pathname === link.href || pathname.startsWith(link.href + '/')

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setIsMobileSidebarOpen(false)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                      isPathActive
                        ? 'text-primary border-primary/30 bg-primary/10'
                        : 'text-muted border-transparent hover:text-text hover:bg-card'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isPathActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </span>
                  </Link>
                )
              })}

              <p className="text-[10px] font-syne font-semibold text-muted mb-3 mt-5 uppercase tracking-[0.2em] px-2">Support</p>
              {builderSupportLinks.map((link) => {
                const Icon = link.icon
                const isPathActive = pathname === link.href || pathname.startsWith(link.href + '/')
                const badgeCount = link.href === '/builder/disputes' ? openDisputes : link.href === '/builder/notifications' ? unreadNotifications : 0

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setIsMobileSidebarOpen(false)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                      isPathActive
                        ? 'text-primary border-primary/30 bg-primary/10'
                        : 'text-muted border-transparent hover:text-text hover:bg-card'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isPathActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </span>
                    {badgeCount > 0 && (
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${link.href === '/builder/disputes' ? 'bg-red/20 text-red' : 'bg-primary/20 text-primary'}`}>
                        {badgeCount}
                      </span>
                    )}
                  </Link>
                )
              })}
            </>
          ) : (
            <>
              <div className="text-xs font-syne font-semibold text-muted mb-4 uppercase tracking-wider px-2">
                {isAdmin ? 'Admin Menu' : 'Contractor Menu'}
              </div>
              {links.map((link) => {
                const Icon = link.icon
                const isPathActive = pathname === link.href || pathname.startsWith(link.href + '/')
                const isActive = isPathActive

                const badgeCount = link.badgeType ? badges[link.badgeType] : 0

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setIsMobileSidebarOpen(false)}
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
                        link.badgeType === 'disputes' ? 'bg-red/20 text-red' : 'bg-primary/20 text-primary'
                      }`}>
                        {badgeCount}
                      </span>
                    )}
                  </Link>
                )
              })}
            </>
          )}
        </div>

        <div className="p-4 border-t border-border/50">
          <div className="mb-4 px-2 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-card border border-border overflow-hidden">
              {user?.imageUrl ? (
                <Image src={user.imageUrl} alt="Profile" width={40} height={40} className="w-full h-full object-cover" />
              ) : null}
            </div>
            <div>
              <p className="text-sm font-medium text-text truncate max-w-[120px]">{user?.fullName}</p>
              <p className="text-xs text-muted truncate max-w-[140px]">{user?.primaryEmailAddress?.emailAddress}</p>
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
        
        <div className="max-w-7xl mx-auto p-4 md:p-8 relative flex-1 w-full flex flex-col">
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[100px] pointer-events-none -z-10" />

          <header className="sticky top-0 z-20 bg-bg/80 backdrop-blur-md border-b border-border/50 mb-6 -mx-4 md:-mx-8 px-4 md:px-8 py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="font-syne font-bold text-2xl md:text-3xl text-text truncate">{pageMeta.title}</h1>
                <p className="text-muted text-sm mt-1">{pageMeta.subtitle}</p>
                <div className="mt-2 flex items-center gap-2 text-xs text-muted overflow-x-auto whitespace-nowrap">
                  {breadcrumb.map((crumb, index) => (
                    <span key={crumb.href} className="inline-flex items-center gap-2">
                      {index > 0 && <span>/</span>}
                      <Link href={crumb.href} className="hover:text-primary transition-colors">{crumb.title}</Link>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  className="relative w-10 h-10 rounded-xl border border-border/60 bg-surface hover:bg-card transition-colors flex items-center justify-center"
                  aria-label="Open notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadNotifications}
                    </span>
                  )}
                </button>

                <div className="relative">
                  <button
                    onClick={() => setIsUserMenuOpen((v) => !v)}
                    className="h-10 px-3 rounded-xl border border-border/60 bg-surface hover:bg-card transition-colors flex items-center gap-2"
                    aria-label="Open user menu"
                  >
                    <span className="text-sm font-medium truncate max-w-[120px]">{user?.firstName || 'Builder'}</span>
                    <ChevronDown className="w-4 h-4 text-muted" />
                  </button>

                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-52 rounded-xl border border-border/60 bg-surface shadow-xl overflow-hidden">
                      <Link href={isBuilder ? '/builder/settings' : '/contractor/settings'} className="block px-4 py-2.5 text-sm hover:bg-card">Account Settings</Link>
                      <Link href={isBuilder ? '/builder/help' : '/contractor'} className="block px-4 py-2.5 text-sm hover:bg-card">Help</Link>
                      <Link href="/" className="block px-4 py-2.5 text-sm hover:bg-card">Back to Landing</Link>
                      <div className="border-t border-border/50" />
                      <SignOutButton>
                        <button className="w-full text-left px-4 py-2.5 text-sm text-red hover:bg-red/10">Sign Out</button>
                      </SignOutButton>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </header>

          {children}
        </div>
      </main>
    </div>
  )
}
