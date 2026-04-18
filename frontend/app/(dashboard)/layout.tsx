'use client'

import { useUser, SignOutButton } from '@clerk/nextjs'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { 
  Home, FolderKanban, Users, ShieldAlert, Settings, LogOut,
  FileSignature, DollarSign, UserCircle, Shield, Gavel, BarChart3,
  Receipt, LineChart, Bell, ClipboardList, Menu, X, PlusCircle,
  ChevronDown, Search, Sun, Moon, Star, CircleHelp, BriefcaseBusiness, Inbox
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Image from 'next/image'
import { useDashboardStore } from '@/lib/dashboardStore'
import { useBuilderSummary } from '@/hooks/useBuilderSummary'
import { useNotificationCounts } from '@/hooks/useNotificationCounts'
import { useDisputeCounts } from '@/hooks/useDisputeCounts'
import { useAdminSidebarCounts } from '@/hooks/useAdminSidebarCounts'
import { useMyBids } from '@/hooks/useMyBids'
import toast from 'react-hot-toast'
import BrandLogo from '@/components/shared/BrandLogo'

type BadgeType = 'disputes' | 'kyc'

type NavLink = {
  name: string
  href: string
  icon: LucideIcon
  badgeType?: BadgeType
  comingSoon?: boolean
}

const getMostSpecificActiveHref = (pathname: string, hrefs: string[]) => {
  const matches = hrefs.filter((href) => pathname === href || pathname.startsWith(`${href}/`))
  if (matches.length === 0) return null
  return matches.sort((a, b) => b.length - a.length)[0]
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser()
  const pathname = usePathname()
  const router = useRouter()

  const [resolvedRole, setResolvedRole] = useState<string | null>(null)
  const [isResolvingRole, setIsResolvingRole] = useState(false)
  const [hasAttemptedRoleResolution, setHasAttemptedRoleResolution] = useState(false)

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light'
    const storedTheme = localStorage.getItem('haq-theme')
    if (storedTheme === 'dark' || storedTheme === 'light') return storedTheme
    return 'dark'
  })
  const {
    unreadNotifications,
    openDisputes,
    setUnreadNotifications,
    setOpenDisputes,
  } = useDashboardStore()

  const clerkRole = (user?.publicMetadata?.role as string) || (user?.unsafeMetadata?.role as string) || null
  const role = clerkRole || resolvedRole
  // Backwards compatibility for role string
  const mappedRole = role === 'admin' ? 'super_admin' : role
  const isBuilder = mappedRole === 'builder'
  const isAdmin = ['super_admin', 'kyc_reviewer', 'finance', 'dispute_admin'].includes(String(mappedRole || ''))
  const isContractor = !isAdmin && !isBuilder

  const { data: builderSummary } = useBuilderSummary()
  const { totalUnread } = useNotificationCounts()
  const { counts: disputeCounts } = useDisputeCounts(isBuilder)
  const { counts: adminCounts } = useAdminSidebarCounts(isAdmin)
  const { total: activeBidsTotal } = useMyBids({ status: 'active', page: 1, limit: 1, enabled: isContractor })

  const badges = {
    disputes: Number(adminCounts.open_disputes || 0),
    kyc: Number(adminCounts.pending_kyc || 0),
  }

  useEffect(() => {
    if (!isLoaded || !user) return
    if (clerkRole) {
      setResolvedRole(null)
      setIsResolvingRole(false)
      setHasAttemptedRoleResolution(true)
      return
    }

    let active = true
    setIsResolvingRole(true)
    setHasAttemptedRoleResolution(false)

    const resolveRole = async () => {
      try {
        const response = await fetch('/api/auth/resolve-role', {
          method: 'GET',
          cache: 'no-store',
        })

        if (!active || !response.ok) return

        const payload = (await response.json()) as {
          role?: string | null
          dashboardPath?: string
        }

        const nextRole = String(payload.role || '').toLowerCase() || null
        setResolvedRole(nextRole)

        const dashboardPath = payload.dashboardPath
        const shouldRedirect =
          typeof dashboardPath === 'string' &&
          dashboardPath !== '/onboarding' &&
          !pathname.startsWith(dashboardPath)

        if (shouldRedirect) {
          router.replace(dashboardPath)
        }
      } catch {
        // Keep user on current route. Middleware still enforces auth.
      } finally {
        if (active) {
          setIsResolvingRole(false)
          setHasAttemptedRoleResolution(true)
        }
      }
    }

    void resolveRole()

    return () => {
      active = false
    }
  }, [clerkRole, isLoaded, pathname, router, user])

  useEffect(() => {
    if (!isLoaded || !user || isResolvingRole) return
    if (!hasAttemptedRoleResolution) return
    if (!clerkRole && !resolvedRole) {
      router.replace('/onboarding')
    }
  }, [clerkRole, hasAttemptedRoleResolution, isLoaded, isResolvingRole, resolvedRole, router, user])

  useEffect(() => {
    setUnreadNotifications(totalUnread)
  }, [setUnreadNotifications, totalUnread])

  useEffect(() => {
    setOpenDisputes(disputeCounts.open)
  }, [disputeCounts.open, setOpenDisputes])

  const builderPrimaryLinks: NavLink[] = [
    { name: 'Overview', href: '/builder', icon: Home },
    { name: 'My Projects', href: '/builder/projects', icon: ClipboardList },
    { name: ' Browse Contractors', href: '/builder/contractors', icon: Search },
    { name: ' My Contractors', href: '/builder/my-contractors', icon: Users, comingSoon: true },
    { name: 'Post New Project', href: '/builder/projects/new', icon: PlusCircle },
  ]

  const builderFinancialLinks: NavLink[] = [
    { name: ' Payments & Escrow', href: '/builder/payments', icon: DollarSign },
    { name: ' Analytics', href: '/builder/analytics', icon: BarChart3, comingSoon: true },
    { name: ' Invoices & TDS', href: '/builder/invoices', icon: Receipt, comingSoon: true },
  ]

  const builderSupportLinks: NavLink[] = [
    { name: ' Disputes', href: '/builder/disputes', icon: Gavel },
    { name: ' Notifications', href: '/builder/notifications', icon: Bell },
    { name: ' Reviews Given', href: '/builder/reviews', icon: Star, comingSoon: true },
    { name: ' Settings', href: '/builder/settings', icon: Settings },
    { name: ' Help & Support', href: '/builder/help', icon: CircleHelp, comingSoon: true },
  ]

  const contractorPrimaryLinks: NavLink[] = [
    { name: 'Overview', href: '/contractor', icon: Home },
    { name: ' Browse Projects', href: '/contractor/browse', icon: Search },
    { name: ' Project Invitations', href: '/contractor/projects/invitations', icon: Inbox },
    { name: ' My Bids', href: '/contractor/bids', icon: BriefcaseBusiness },
    { name: 'My Active Projects', href: '/contractor/active-projects', icon: FileSignature },
    { name: 'Submit Milestones', href: '/contractor/milestones', icon: ShieldAlert },
  ]

  const contractorFinancialLinks: NavLink[] = [
    { name: ' Earnings & Payments', href: '/contractor/earnings', icon: DollarSign },
    { name: ' TDS Records', href: '/contractor/tds', icon: Receipt, comingSoon: true },
  ]

  const contractorProfileLinks: NavLink[] = [
    { name: ' Notifications', href: '/contractor/notifications', icon: Bell },
    { name: ' Disputes', href: '/contractor/disputes', icon: Gavel },
    { name: ' My Profile & KYC', href: '/contractor/profile', icon: UserCircle },
    { name: ' Settings', href: '/contractor/settings', icon: Settings },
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

  const contractorAllLinks = [...contractorPrimaryLinks, ...contractorFinancialLinks, ...contractorProfileLinks]
  const links = isAdmin ? adminLinks : isBuilder ? [...builderPrimaryLinks, ...builderFinancialLinks, ...builderSupportLinks] : contractorAllLinks
  const builderPrimaryActiveHref = getMostSpecificActiveHref(pathname, builderPrimaryLinks.map((link) => link.href))
  const builderFinancialActiveHref = getMostSpecificActiveHref(pathname, builderFinancialLinks.map((link) => link.href))
  const builderSupportActiveHref = getMostSpecificActiveHref(pathname, builderSupportLinks.map((link) => link.href))
  const contractorPrimaryActiveHref = getMostSpecificActiveHref(pathname, contractorPrimaryLinks.map((l) => l.href))
  const contractorFinancialActiveHref = getMostSpecificActiveHref(pathname, contractorFinancialLinks.map((l) => l.href))
  const contractorProfileActiveHref = getMostSpecificActiveHref(pathname, contractorProfileLinks.map((l) => l.href))
  const generalActiveHref = getMostSpecificActiveHref(pathname, links.map((link) => link.href))
  const userMenuLabel = user?.firstName || (isAdmin ? 'Admin' : isBuilder ? 'Builder' : 'Contractor')
  const accountSettingsHref = isAdmin ? '/admin/settings' : isBuilder ? '/builder' : '/contractor/settings'
  const helpHref = isAdmin ? '/admin/overview' : isBuilder ? '/builder' : '/contractor'
  const notificationsHref = isAdmin ? '/admin/notifications' : isBuilder ? '/builder/notifications' : '/contractor/notifications'

  const pageMeta = useMemo(() => {
    const map: Record<string, { title: string; subtitle: string }> = {
      '/builder': { title: 'Overview', subtitle: 'Live metrics and project actions' },
      '/builder/projects': { title: 'My Projects', subtitle: 'Manage and track all your construction projects' },
      '/builder/projects/new': { title: 'Post New Project', subtitle: 'Create project and define milestones' },
      '/builder/contractors': { title: 'Browse Contractors', subtitle: 'Discover verified contractors for your projects' },
      '/builder/payments': { title: 'Payments & Escrow', subtitle: 'Manage your project funds, escrow accounts, and payment history' },
      '/builder/disputes': { title: 'Disputes', subtitle: 'Manage and track all your project disputes' },
      '/builder/notifications': { title: 'Notifications', subtitle: 'Stay updated with payments, milestones, and dispute events' },
      '/builder/settings': { title: 'Settings', subtitle: 'Manage your account and preferences' },
      '/contractor': { title: 'Contractor Overview', subtitle: 'Your active projects, milestones, and earnings' },
      '/contractor/browse': { title: 'Browse Projects', subtitle: 'Find open projects and place competitive bids' },
      '/contractor/projects/invitations': { title: 'Project Invitations', subtitle: 'Review, accept, or decline direct builder invitations' },
      '/contractor/projects': { title: 'Project Workspace', subtitle: 'Track project milestones, payouts, and updates' },
      '/contractor/bids': { title: 'My Bids', subtitle: 'Track all your submitted bids' },
      '/contractor/active-projects': { title: 'Active Projects', subtitle: 'Track your ongoing project progress and milestones' },
      '/contractor/milestones': { title: 'Milestone Submissions', subtitle: 'Submit proof-of-work and track approvals' },
      '/contractor/earnings': { title: 'Earnings & Payments', subtitle: 'Your payment history and pending releases' },
      '/contractor/tds': { title: 'TDS Records', subtitle: 'Tax deducted at source records' },
      '/contractor/notifications': { title: 'Notifications', subtitle: 'Stay updated with project and payment events' },
      '/contractor/disputes': { title: 'Disputes', subtitle: 'Respond to builder disputes and track admin rulings' },
      '/contractor/profile': { title: 'Profile & KYC', subtitle: 'Manage your profile, documents and availability' },
      '/contractor/settings': { title: 'Settings', subtitle: 'Manage your account and preferences' },
    }

    const matchedKey = Object.keys(map)
      .sort((a, b) => b.length - a.length)
      .find((key) => pathname === key || pathname.startsWith(`${key}/`))

    if (matchedKey) {
      return map[matchedKey]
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

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    const root = document.documentElement
    root.classList.toggle('light', nextTheme === 'light')
    root.style.colorScheme = nextTheme
    localStorage.setItem('haq-theme', nextTheme)
    setTheme(nextTheme)
  }

  if (!isLoaded || (user && !clerkRole && isResolvingRole && !resolvedRole)) {
    return <div className="min-h-screen bg-bg flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>
  }

  return (
    <div className="min-h-screen dashboard-grid-bg text-text flex">
      {/* Mobile Sidebar Overlay */}
      <div 
        className={`md:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-30 transition-opacity duration-200 ${
          isMobileSidebarOpen ? 'opacity-100 visible' : 'opacity-0 invisible'
        }`}
        onClick={() => setIsMobileSidebarOpen(false)}
      />

      {/* Sidebar */}
      <aside className={`w-72 md:w-[18.5rem] bg-surface flex flex-col fixed inset-y-0 left-0 z-40 transform transition-transform duration-200 md:translate-x-0 border-r border-border ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-16 flex items-center px-5 border-b border-border bg-surface">
          <Link href="/landing" className="flex items-center gap-2 group">
            <BrandLogo text="DROITS" iconClassName="w-5 h-5" textClassName="text-lg text-text" />
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto py-6 px-4 space-y-1 relative">
          {isBuilder ? (
            <>
              <p className="text-[10px] font-semibold text-muted mb-3 uppercase tracking-[0.14em] px-2">Builder Menu</p>

              {builderPrimaryLinks.map((link) => {
                const Icon = link.icon
                const isPathActive = builderPrimaryActiveHref === link.href
                const badgeCount = link.href === '/builder/projects' ? Math.max(0, builderSummary?.total_projects || 0) : 0

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={(event) => {
                      if (link.comingSoon) {
                        event.preventDefault()
                        toast('Coming soon')
                      }
                      setIsMobileSidebarOpen(false)
                    }}
                    className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 border ${
                      isPathActive
                        ? 'text-text border-border bg-card'
                        : 'text-muted border-transparent hover:text-text hover:bg-card'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isPathActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </span>
                    {badgeCount > 0 && (
                      <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-[#0A0F1A]">
                        {badgeCount}
                      </span>
                    )}
                  </Link>
                )
              })}

              {builderFinancialLinks.length > 0 ? <p className="text-[10px] font-syne font-semibold text-muted mb-3 uppercase tracking-[0.2em] px-2">Financials</p> : null}
              {builderFinancialLinks.map((link) => {
                const Icon = link.icon
                const isPathActive = builderFinancialActiveHref === link.href

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={(event) => {
                      if (link.comingSoon) {
                        event.preventDefault()
                        toast('Coming soon')
                      }
                      setIsMobileSidebarOpen(false)
                    }}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                      isPathActive
                        ? 'text-text border-border bg-card'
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

              {builderSupportLinks.length > 0 ? <p className="text-[10px] font-syne font-semibold text-muted mb-3 mt-5 uppercase tracking-[0.2em] px-2">Support</p> : null}
              {builderSupportLinks.map((link) => {
                const Icon = link.icon
                const isPathActive = builderSupportActiveHref === link.href
                const badgeCount = link.href === '/builder/disputes' ? openDisputes : link.href === '/builder/notifications' ? unreadNotifications : 0

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setIsMobileSidebarOpen(false)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                      isPathActive
                        ? 'text-text border-border bg-card'
                        : 'text-muted border-transparent hover:text-text hover:bg-card'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isPathActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </span>
                    {badgeCount > 0 && (
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                        link.href === '/builder/disputes'
                          ? 'bg-red/15 text-red'
                          : link.href === '/builder/notifications'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-card text-muted'
                      }`}>
                        {badgeCount}
                      </span>
                    )}
                  </Link>
                )
              })}
            </>
          ) : isContractor ? (
            <>
              <p className="text-[10px] font-semibold text-muted mb-3 uppercase tracking-[0.14em] px-2">Contractor Menu</p>
              {contractorPrimaryLinks.map((link) => {
                const Icon = link.icon
                const isActive = contractorPrimaryActiveHref === link.href
                const badgeCount = link.href === '/contractor/bids' ? Number(activeBidsTotal || 0) : 0
                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={(event) => {
                      if (link.comingSoon) { event.preventDefault(); toast('Coming soon') }
                      setIsMobileSidebarOpen(false)
                    }}
                    className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 border ${
                      isActive ? 'text-text border-border bg-card' : 'text-muted border-transparent hover:text-text hover:bg-card'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </span>
                    {badgeCount > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-primary/20 text-primary">
                        {badgeCount}
                      </span>
                    )}
                  </Link>
                )
              })}

              <p className="text-[10px] font-syne font-semibold text-muted mb-3 mt-5 uppercase tracking-[0.2em] px-2">Financials</p>
              {contractorFinancialLinks.map((link) => {
                const Icon = link.icon
                const isActive = contractorFinancialActiveHref === link.href
                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={(event) => {
                      if (link.comingSoon) { event.preventDefault(); toast('Coming soon') }
                      setIsMobileSidebarOpen(false)
                    }}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                      isActive ? 'text-text border-border bg-card' : 'text-muted border-transparent hover:text-text hover:bg-card'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </span>
                  </Link>
                )
              })}

              <p className="text-[10px] font-syne font-semibold text-muted mb-3 mt-5 uppercase tracking-[0.2em] px-2">Profile</p>
              {contractorProfileLinks.map((link) => {
                const Icon = link.icon
                const isActive = contractorProfileActiveHref === link.href
                const badgeCount = link.href === '/contractor/notifications' ? unreadNotifications : 0
                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setIsMobileSidebarOpen(false)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                      isActive ? 'text-text border-border bg-card' : 'text-muted border-transparent hover:text-text hover:bg-card'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </span>
                    {badgeCount > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300">
                        {badgeCount}
                      </span>
                    )}
                  </Link>
                )
              })}
            </>
          ) : (
            <>
              <div className="text-xs font-semibold text-muted mb-4 uppercase tracking-[0.14em] px-2">Admin Menu</div>
              {links.map((link) => {
                const Icon = link.icon
                const isActive = generalActiveHref === link.href
                const badgeCount = link.badgeType ? badges[link.badgeType] : 0
                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setIsMobileSidebarOpen(false)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive ? 'bg-card text-text border border-border' : 'text-muted hover:text-text hover:bg-card border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : ''}`} />
                      {link.name}
                    </div>
                    {badgeCount > 0 && (
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                        link.badgeType === 'disputes' ? 'bg-red/15 text-red' : 'bg-card text-muted'
                      }`}>{badgeCount}</span>
                    )}
                  </Link>
                )
              })}
            </>
          )}
        </div>

        <div className="p-4 border-t border-border bg-surface">
          <div className="mb-4 px-2 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-card border border-border overflow-hidden shadow-sm">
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
      <main className="flex-1 md:pl-[18.5rem] w-full flex flex-col min-h-screen">
        {/* Top Header Mobile (Hidden on Desktop) */}
        <div className="md:hidden sticky top-0 bg-surface backdrop-blur-md border-b border-border h-16 flex items-center justify-between px-4 z-20">
          <Link href="/landing" className="flex items-center gap-2">
            <BrandLogo text="DROITS" iconClassName="w-5 h-5" textClassName="text-lg text-text" />
          </Link>
          <button 
            onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            className="p-2 text-text hover:text-primary transition-colors focus:outline-none"
            aria-label="Toggle Sidebar"
          >
            {isMobileSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
        
        <div className="max-w-7xl mx-auto p-4 md:p-8 relative flex-1 w-full flex flex-col fade-up">

          <header className="sticky top-0 z-20 bg-bg backdrop-blur-md border-b border-border mb-6 -mx-4 md:-mx-8 px-4 md:px-8 py-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <h1 className="font-semibold text-2xl md:text-3xl text-text truncate">{pageMeta.title}</h1>
                <p className="text-muted text-sm mt-1">{pageMeta.subtitle}</p>
                <div className="mt-2 flex items-center gap-2 text-xs text-muted overflow-x-auto whitespace-nowrap">
                  {breadcrumb.map((crumb, index) => (
                    <span key={crumb.href} className="inline-flex items-center gap-2">
                      {index > 0 && <span>/</span>}
                      <Link href={crumb.href} className="hover:text-text transition-colors">{crumb.title}</Link>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3">
                <div className="hidden md:flex items-center gap-2 h-10 min-w-[240px] rounded-xl border border-border bg-surface px-3">
                  <Search className="h-4 w-4 text-muted" />
                  <input
                    type="text"
                    placeholder="Search anything..."
                    className="w-full bg-transparent text-sm text-text placeholder:text-muted outline-none"
                  />
                </div>
                <Link
                  href={notificationsHref}
                  className="relative w-10 h-10 rounded-xl border border-border bg-surface hover:bg-card transition-colors flex items-center justify-center"
                  aria-label="Open notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadNotifications}
                    </span>
                  )}
                </Link>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="h-10 w-10 rounded-xl border border-border bg-surface hover:bg-card transition-colors flex items-center justify-center"
                  aria-label="Toggle theme"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4 text-muted" /> : <Moon className="w-4 h-4 text-muted" />}
                </button>

                <div className="relative">
                  <button
                    onClick={() => setIsUserMenuOpen((v) => !v)}
                    className="h-10 px-3 rounded-xl border border-border bg-surface hover:bg-card transition-colors flex items-center gap-2"
                    aria-label="Open user menu"
                  >
                    <span className="text-sm font-medium truncate max-w-[120px]">{userMenuLabel}</span>
                    <ChevronDown className="w-4 h-4 text-muted" />
                  </button>

                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-52 rounded-xl border border-border bg-surface overflow-hidden fade-up">
                      <Link href={accountSettingsHref} className="block px-4 py-2.5 text-sm hover:bg-card">Account Settings</Link>
                      <Link href={helpHref} className="block px-4 py-2.5 text-sm hover:bg-card">Help</Link>
                      <Link href="/landing" className="block px-4 py-2.5 text-sm hover:bg-card">Back to Landing</Link>
                      <div className="border-t border-border/70" />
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
