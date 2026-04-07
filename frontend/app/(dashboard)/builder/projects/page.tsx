'use client'

import { abbreviateAmount } from '@/lib/format'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import {
  AlertTriangle,
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Factory,
  FileText,
  Hammer,
  House,
  LayoutGrid,
  List,
  MapPin,
  MoreVertical,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react'
import { gsap } from '@/lib/gsap'
import { useBuilderSummary } from '@/hooks/useBuilderSummary'

type ProjectStatus = 'open' | 'funded' | 'in_progress' | 'completed' | 'disputed' | 'cancelled'
type ProjectType = 'residential' | 'commercial' | 'industrial' | 'renovation'
type ViewMode = 'card' | 'table'
type SortMode = 'newest' | 'oldest' | 'budget_high' | 'deadline_near'

interface Project {
  id: string
  friendly_id?: number | null
  title: string
  status: ProjectStatus
  project_type: ProjectType
  city: string | null
  escrow_amount: number
  total_amount?: number
  end_date: string | null
  contractor_name: string | null
  contractor_rating: number | null
  contractor_photo: string | null
  total_milestones: number
  completed_milestones: number
  pending_milestones: number
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})
const PROJECTS_REFRESH_KEY = 'haq_builder_projects_force_refresh'

const statusOptions = [
  { label: 'All Status', value: 'all' },
  { label: 'Open', value: 'open' },
  { label: 'Funded', value: 'funded' },
  { label: 'In Progress', value: 'in_progress' },
  { label: 'Completed', value: 'completed' },
  { label: 'Disputed', value: 'disputed' },
  { label: 'Cancelled', value: 'cancelled' },
]

const typeOptions = [
  { label: 'All Types', value: 'all' },
  { label: 'Residential', value: 'residential' },
  { label: 'Commercial', value: 'commercial' },
  { label: 'Industrial', value: 'industrial' },
  { label: 'Renovation', value: 'renovation' },
]

const sortOptions = [
  { label: 'Newest First', value: 'newest' },
  { label: 'Oldest First', value: 'oldest' },
  { label: 'Highest Budget', value: 'budget_high' },
  { label: 'Nearest Deadline', value: 'deadline_near' },
]

const statusStyles: Record<ProjectStatus, string> = {
  open: 'bg-surface text-muted border border-border/70',
  funded: 'bg-[rgba(63,185,80,0.12)] text-[#3FB950] border border-[rgba(63,185,80,0.35)]',
  in_progress: 'bg-surface text-[#9BA3AF] border border-border/70',
  completed: 'bg-[rgba(34,197,94,0.12)] text-[#22C55E] border border-[rgba(34,197,94,0.3)]',
  disputed: 'bg-[rgba(239,68,68,0.12)] text-[#EF4444] border border-[rgba(239,68,68,0.3)]',
  cancelled: 'bg-[rgba(107,114,128,0.12)] text-[#6B7280] border border-[rgba(107,114,128,0.3)]',
}

const typeMeta: Record<ProjectType, { label: string; icon: typeof House }> = {
  residential: { label: 'Residential', icon: House },
  commercial: { label: 'Commercial', icon: Building2 },
  industrial: { label: 'Industrial', icon: Factory },
  renovation: { label: 'Renovation', icon: Hammer },
}

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const formatDate = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

const calculateDaysRemaining = (value?: string | null) => {
  if (!value) return null
  const end = new Date(value)
  if (Number.isNaN(end.getTime())) return null

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  end.setHours(0, 0, 0, 0)

  return Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

const getDeadlineTone = (daysRemaining: number | null) => {
  if (daysRemaining === null) return { text: '—', className: 'text-[#888888]' }
  if (daysRemaining < 0) return { text: 'OVERDUE', className: 'text-[#EF4444] font-bold' }
  if (daysRemaining < 7) return { text: `${daysRemaining} days left`, className: 'text-[#EF4444]' }
  if (daysRemaining <= 14) return { text: `${daysRemaining} days left`, className: 'text-[#F97316]' }
  return { text: `${daysRemaining} days left`, className: 'text-[#888888]' }
}

export default function BuilderProjectsPage() {
  const router = useRouter()
  const { user, isLoaded } = useUser()
  const { data: summary } = useBuilderSummary()

  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const initialAnimationDone = useRef(false)
  const animationReasonRef = useRef<'initial' | 'filter'>('initial')

  const [rawSearch, setRawSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [type, setType] = useState('all')
  const [sort, setSort] = useState<SortMode>('newest')
  const [page, setPage] = useState(1)
  const [viewMode, setViewMode] = useState<ViewMode>('table')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)

  const [projects, setProjects] = useState<Project[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(rawSearch), 400)
    return () => clearTimeout(timer)
  }, [rawSearch])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const saved = window.localStorage.getItem('projectViewMode')
    if (saved === 'card' || saved === 'table') {
      setViewMode(saved)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.localStorage.setItem('projectViewMode', viewMode)
  }, [viewMode])

  const fetchProjects = useCallback(async () => {
    if (!isLoaded) return
    if (!user?.id) {
      setLoading(false)
      setError('Unauthorized')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const params = new URLSearchParams({
        search: debouncedSearch.trim(),
        status,
        type,
        sort,
        page: String(page),
        limit: '12',
      })

      const res = await axios.get<{ projects: Project[]; total: number; total_pages: number }>(
        `${API_BASE}/projects/my?${params.toString()}`,
        { headers: authHeaders(user.id) },
      )

      setProjects(res.data.projects || [])
      setTotalPages(res.data.total_pages || 0)
    } catch (err: unknown) {
      console.error('useProjects error:', axios.isAxiosError(err) ? err.response?.data || err.message : err)
      const message = axios.isAxiosError(err)
        ? err.response?.data?.error || err.message
        : err instanceof Error
          ? err.message
          : 'Failed to load projects'
      setError(message)
      setProjects([])
      setTotalPages(0)
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, isLoaded, page, sort, status, type, user?.id])

  useEffect(() => {
    fetchProjects()
  }, [fetchProjects])

  useEffect(() => {
    console.log('Projects state:', { projects, loading, error, total: totalPages })
  }, [projects, loading, error, totalPages])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const shouldForceRefresh = sessionStorage.getItem(PROJECTS_REFRESH_KEY) === '1'
    if (!shouldForceRefresh) return

    sessionStorage.removeItem(PROJECTS_REFRESH_KEY)
    fetchProjects()
  }, [fetchProjects])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (!target.closest('[data-menu-root="project-menu"]')) {
        setOpenMenuId(null)
      }
    }

    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!rootRef.current) return

    const ctx = gsap.context(() => {
      if (!loading && !initialAnimationDone.current) {
        gsap.from('.project-card', {
          y: 24,
          opacity: 0,
          duration: 0.45,
          stagger: 0.08,
          ease: 'power2.out',
          delay: 0.1,
        })
        initialAnimationDone.current = true
        animationReasonRef.current = 'initial'
      }
    }, rootRef)

    return () => ctx.revert()
  }, [loading, projects])

  useEffect(() => {
    if (animationReasonRef.current !== 'filter') return
    if (loading) return

    const ctx = gsap.context(() => {
      gsap.to('.projects-container', { opacity: 1, duration: 0.2 })
      gsap.from('.project-card', {
        y: 16,
        opacity: 0,
        stagger: 0.06,
        duration: 0.35,
      })
    }, rootRef)

    animationReasonRef.current = 'initial'

    return () => ctx.revert()
  }, [loading, projects])

  const onFiltersChanged = useCallback(() => {
    if (!rootRef.current || !initialAnimationDone.current) return

    animationReasonRef.current = 'filter'

    gsap.to('.projects-container', {
      opacity: 0,
      duration: 0.15,
    })
  }, [])

  const setSearchValue = (value: string) => {
    onFiltersChanged()
    setRawSearch(value)
    setPage(1)
  }

  const setStatusFilter = (value: string) => {
    onFiltersChanged()
    setStatus(value)
    setPage(1)
  }

  const setTypeFilter = (value: string) => {
    onFiltersChanged()
    setType(value)
    setPage(1)
  }

  const setSortFilter = (value: SortMode) => {
    onFiltersChanged()
    setSort(value)
    setPage(1)
  }

  const changePage = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return
    onFiltersChanged()
    setPage(nextPage)
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const clearAllFilters = () => {
    onFiltersChanged()
    setRawSearch('')
    setDebouncedSearch('')
    setStatus('all')
    setType('all')
    setSort('newest')
    setPage(1)
  }
  const hasAnyProjects = (summary?.total_projects || 0) > 0 || projects.length > 0

  const renderStatusPill = (projectStatus: ProjectStatus) => (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] ${statusStyles[projectStatus]}`}>
      {projectStatus.replaceAll('_', ' ')}
    </span>
  )

  const triggerComingSoon = (label: string) => {
    window.alert(`${label} coming soon`)
  }

  const handleCancelProject = (projectId: string) => {
    const shouldCancel = window.confirm('Are you sure you want to cancel this project?')
    if (!shouldCancel) return

    triggerComingSoon('Cancel Project')
    setOpenMenuId(null)
    router.push(`/builder/projects/${projectId}`)
  }

  const renderPrimaryAction = (project: Project) => {
    const pending = project.pending_milestones || 0

    if (project.status === 'open') {
      return (
        <button
          type="button"
          onClick={() => router.push('/builder/payments')}
          className="btn-primary w-full rounded-xl px-3 py-2 text-sm"
        >
           Fund Escrow
        </button>
      )
    }

    if (project.status === 'funded') {
      return (
        <button
          type="button"
          onClick={() => router.push('/builder/contractors')}
          className="w-full rounded-xl border border-primary px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/10"
        >
           Browse Contractors
        </button>
      )
    }

    if (project.status === 'in_progress') {
      if (pending > 0) {
        return (
          <button
            type="button"
            onClick={() => router.push(`/builder/projects/${project.id}`)}
            className="btn-primary w-full rounded-xl px-3 py-2 text-sm"
          >
             Review {pending} Milestone{pending > 1 ? 's' : ''}
          </button>
        )
      }

      return (
        <button
          type="button"
          onClick={() => router.push(`/builder/projects/${project.id}`)}
          className="w-full rounded-xl border border-border/70 px-3 py-2 text-sm font-semibold text-text hover:bg-card"
        >
           View Milestones
        </button>
      )
    }

    if (project.status === 'completed') {
      return (
        <button
          type="button"
          onClick={() => router.push(`/builder/projects/${project.id}`)}
          className="w-full rounded-xl border border-border/70 px-3 py-2 text-sm font-semibold text-text hover:bg-card"
        >
           View Report
        </button>
      )
    }

    if (project.status === 'disputed') {
      return (
        <button
          type="button"
          onClick={() => router.push(`/builder/disputes?project=${project.id}`)}
          className="w-full rounded-xl border border-[rgba(239,68,68,0.45)] px-3 py-2 text-sm font-semibold text-[#EF4444] hover:bg-[rgba(239,68,68,0.08)]"
        >
           View Dispute
        </button>
      )
    }

    return (
      <button
        type="button"
        onClick={() => router.push(`/builder/projects/${project.id}`)}
        className="w-full rounded-xl border border-border/70 px-3 py-2 text-sm font-semibold text-text hover:bg-card"
      >
         View Details
      </button>
    )
  }

  const pageNumbers = useMemo(() => Array.from({ length: totalPages }, (_, index) => index + 1), [totalPages])

  return (
    <div ref={rootRef} className="page-content space-y-6 pb-8">
      <section className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-syne text-[28px] font-bold text-text">My Projects</h1>
          <p className="mt-1 text-sm text-muted">Manage and track all your construction projects</p>
        </div>

        <button
          type="button"
          onClick={() => router.push('/builder/projects/new')}
          className="btn-primary inline-flex items-center px-4 py-2.5 text-sm"
        >
          + Post New Project
        </button>
      </section>

      <section className="py-2 border-b border-border/70 pb-6">
        <p className="text-sm text-muted">Welcome back</p>
        <h2 className="mt-1 max-w-xl text-2xl font-semibold text-text">Keep your projects on track with cleaner visibility and faster actions.</h2>
        <button
          type="button"
          onClick={() => router.push('/builder/projects/new')}
          className="btn-primary mt-4 px-4 py-2 text-sm"
        >
          Start a new project
        </button>
      </section>

      <section className="border-b border-border/70 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={rawSearch}
              onChange={(event) => setSearchValue(event.target.value)}
              placeholder="Search by project name or ID..."
              className="h-10 w-full rounded-xl border border-border/70 bg-card pl-9 pr-3 text-sm text-text outline-none transition focus:border-primary"
            />
          </div>

          <select
            value={status}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-10 min-w-[140px] rounded-xl border border-border/70 bg-card px-3 text-sm text-text outline-none focus:border-primary"
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={type}
            onChange={(event) => setTypeFilter(event.target.value)}
            className="h-10 min-w-[130px] rounded-xl border border-border/70 bg-card px-3 text-sm text-text outline-none focus:border-primary"
          >
            {typeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(event) => setSortFilter(event.target.value as SortMode)}
            className="h-10 min-w-[140px] rounded-xl border border-border/70 bg-card px-3 text-sm text-text outline-none focus:border-primary"
          >
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border/70 transition ${
                viewMode === 'card' ? 'bg-primary text-[#0A0F1A]' : 'bg-card text-muted'
              }`}
              aria-label="Card view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border/70 transition ${
                viewMode === 'table' ? 'bg-primary text-[#0A0F1A]' : 'bg-card text-muted'
              }`}
              aria-label="Table view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {error ? (
        <section className="mb-4 rounded-xl border p-4 text-sm" style={{ background: 'rgba(239,68,68,0.1)', borderColor: 'rgba(239,68,68,0.3)', color: '#EF4444' }}>
           {error} —{' '}
          <button type="button" onClick={() => fetchProjects()} className="font-semibold underline">
            Retry
          </button>
        </section>
      ) : null}

      <section ref={listRef} className="projects-container">
        {loading ? (
          viewMode === 'card' ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="rounded-[20px] border border-border/70 bg-card p-4">
                  <div className="pulse h-6 w-24 rounded-full bg-border" />
                  <div className="pulse mt-4 h-5 w-2/3 rounded bg-border" />
                  <div className="pulse mt-2 h-4 w-3/4 rounded bg-border" />
                  <div className="pulse mt-4 h-10 w-1/2 rounded bg-border" />
                  <div className="mt-5 grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
                    <div className="pulse h-12 rounded bg-border" />
                    <div className="pulse h-12 rounded bg-border" />
                    <div className="pulse h-12 rounded bg-border" />
                  </div>
                  <div className="pulse mt-5 h-9 w-full rounded-lg bg-border" />
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border/70">
              <div className="space-y-1 bg-card p-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="pulse h-12 rounded bg-border" />
                ))}
              </div>
            </div>
          )
        ) : !hasAnyProjects ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center py-12 text-center">
            <div className="text-5xl"></div>
            <p className="mt-4 font-syne text-[20px] font-bold text-text">No projects yet</p>
            <p className="mt-2 text-sm text-muted">Post your first project and connect with verified contractors.</p>
            <button
              type="button"
              onClick={() => router.push('/builder/projects/new')}
              className="btn-primary mt-5 px-4 py-2 text-sm"
            >
              + Post New Project
            </button>
          </div>
        ) : projects.length === 0 ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center py-12 text-center">
            <div className="text-5xl"></div>
            <p className="mt-4 font-syne text-[20px] font-bold text-text">No projects match your filters</p>
            <p className="mt-2 text-sm text-muted">Try adjusting your search or filters.</p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-5 rounded-xl border border-border/70 px-4 py-2 text-sm font-semibold text-muted"
            >
              Clear All Filters
            </button>
          </div>
        ) : viewMode === 'card' ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {projects.map((project) => {
              const projectType = typeMeta[project.project_type] || typeMeta.residential
              const TypeIcon = projectType.icon
              const milestonePercent = project.total_milestones > 0
                ? Math.min(100, Math.round((project.completed_milestones / project.total_milestones) * 100))
                : 0
              const daysRemaining = calculateDaysRemaining(project.end_date)
              const deadlineTone = getDeadlineTone(daysRemaining)

              return (
                <article
                  key={project.id}
                  className="project-card rounded-xl border border-border/80 bg-card p-4 transition-colors duration-150 hover:border-border"
                >
                  <div className="flex items-start justify-between gap-2">
                    {renderStatusPill(project.status)}

                    <div className="relative" data-menu-root="project-menu">
                      <button
                        type="button"
                        onClick={() => setOpenMenuId((prev) => (prev === project.id ? null : project.id))}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted hover:text-text"
                        aria-label="Open actions"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>

                      {openMenuId === project.id ? (
                        <div className="absolute right-0 top-9 z-10 w-48 rounded-xl border border-border/70 bg-surface p-1">
                          <button
                            type="button"
                            onClick={() => {
                              router.push(`/builder/projects/${project.id}`)
                              setOpenMenuId(null)
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-text hover:bg-card"
                          >
                            <Eye className="h-4 w-4" /> View Details
                          </button>

                          <button
                            type="button"
                            onClick={() => triggerComingSoon('Download Report')}
                            className="flex w-full cursor-not-allowed items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-muted"
                          >
                            <FileText className="h-4 w-4" /> Download Report
                          </button>

                          {project.status === 'open' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => triggerComingSoon('Edit Project')}
                                className="flex w-full cursor-not-allowed items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-muted"
                              >
                                <Pencil className="h-4 w-4" /> Edit Project
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCancelProject(project.id)}
                                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-[#EF4444] hover:bg-[rgba(239,68,68,0.08)]"
                              >
                                <Trash2 className="h-4 w-4" /> Cancel Project
                              </button>
                            </>
                          ) : null}

                          {project.status === 'in_progress' ? (
                            <button
                              type="button"
                              onClick={() => {
                                router.push(`/builder/disputes?project=${project.id}`)
                                setOpenMenuId(null)
                              }}
                              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-[#EF4444] hover:bg-[rgba(239,68,68,0.08)]"
                            >
                              <AlertTriangle className="h-4 w-4" /> Raise Dispute
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="pt-3">
                    <h3 className="truncate font-syne text-[17px] font-bold text-text">{project.title}</h3>
                    <p className="mt-1 flex items-center gap-1.5 truncate text-[13px] text-muted">
                      <span>#{project.friendly_id || project.id.slice(0, 8)}</span>
                      <span>•</span>
                      <TypeIcon className="h-3.5 w-3.5" />
                      <span>{projectType.label}</span>
                      <span>•</span>
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{project.city || '—'}</span>
                    </p>
                  </div>

                  <div className="pt-2">
                    {project.contractor_name ? (
                      <div className="flex items-center gap-2">
                        {project.contractor_photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={project.contractor_photo}
                            alt={project.contractor_name}
                            className="h-7 w-7 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-xs text-muted border border-border/70">
                            {(project.contractor_name || '?').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <p className="text-sm text-text">
                          {project.contractor_name}{' '}
                          <span className="font-semibold text-muted">{(project.contractor_rating || 0).toFixed(1)}</span>
                        </p>
                      </div>
                    ) : (
                      <p className="text-sm italic text-muted"> Not Assigned</p>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.08em] text-muted">Escrow Locked</p>
                      <p className="mt-1 text-[15px] font-semibold text-[#E5E7EB]">{formatINR(project.escrow_amount || 0)}</p>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase tracking-[0.08em] text-muted">Milestones</p>
                      <p className="mt-1 text-[15px] font-bold text-text">
                        {project.completed_milestones}/{project.total_milestones}
                      </p>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-border">
                        <div className="h-full rounded-full bg-[#30363D]" style={{ width: `${milestonePercent}%` }} />
                      </div>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase tracking-[0.08em] text-muted">Deadline</p>
                      <p className="mt-1 text-[15px] font-bold text-text">{formatDate(project.end_date)}</p>
                      <p className={`mt-1 text-xs ${deadlineTone.className}`}>{deadlineTone.text}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex-1">{renderPrimaryAction(project)}</div>
                    <button
                      type="button"
                      onClick={() => router.push(`/builder/projects/${project.id}`)}
                      className="text-sm font-semibold text-muted hover:text-text"
                    >
                      View Details →
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
            <div className="overflow-x-auto border-y border-border/70 bg-transparent mt-2">
            <table className="w-full min-w-[980px] overflow-hidden">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.1em] text-muted border-b border-border/70">
                  <th className="w-10 px-4 py-3">#</th>
                  <th className="min-w-[200px] px-4 py-3">Project Name</th>
                  <th className="w-[100px] px-4 py-3">Type</th>
                  <th className="w-[100px] px-4 py-3">City</th>
                  <th className="w-[140px] px-4 py-3">Contractor</th>
                  <th className="w-[100px] px-4 py-3 text-center">Milestones</th>
                  <th className="w-[120px] px-4 py-3">Escrow</th>
                  <th className="w-[110px] px-4 py-3">Status</th>
                  <th className="w-[120px] px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project, index) => {
                  const rowNo = (page - 1) * 12 + index + 1
                  const projectType = typeMeta[project.project_type] || typeMeta.residential
                  const TypeIcon = projectType.icon
                  const milestonePercent = project.total_milestones > 0
                    ? Math.min(100, Math.round((project.completed_milestones / project.total_milestones) * 100))
                    : 0

                  return (
                    <tr
                      key={project.id}
                      className={`border-b border-border/70 hover:bg-card`}
                    >
                      <td className="px-4 py-3 text-sm text-muted">{rowNo}</td>
                      <td className="px-4 py-3">
                        <p className="text-sm text-text">{project.title}</p>
                        <p className="mt-0.5 text-xs text-muted">#{project.friendly_id || project.id.slice(0, 8)}</p>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted">
                        <div className="flex items-center gap-1.5">
                          <TypeIcon className="h-3.5 w-3.5" /> {projectType.label}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5" /> {project.city || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-text">
                        {project.contractor_name ? (
                          <div className="flex items-center gap-2">
                            {project.contractor_photo ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={project.contractor_photo}
                                alt={project.contractor_name}
                                className="h-6 w-6 rounded-full object-cover"
                              />
                            ) : (
                              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-surface text-[11px] text-muted border border-border/70">
                                {(project.contractor_name || '?').charAt(0).toUpperCase()}
                              </div>
                            )}
                            <span>{project.contractor_name}</span>
                          </div>
                        ) : (
                          <span className="italic text-muted">Not Assigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-text">
                        <div>{project.completed_milestones}/{project.total_milestones}</div>
                        <div className="mx-auto mt-1 h-1 w-16 overflow-hidden rounded-full bg-border/80">
                          <div className="h-full rounded-full bg-[#30363D]" style={{ width: `${milestonePercent}%` }} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-text">{formatINR(project.escrow_amount || 0)}</td>
                      <td className="px-4 py-3">{renderStatusPill(project.status)}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => router.push(`/builder/projects/${project.id}`)}
                          className="rounded-md border border-border/70 px-2.5 py-1 text-xs font-semibold text-muted"
                        >
                          Manage →
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {totalPages > 1 ? (
        <section className="flex flex-wrap items-center gap-2 pt-4">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => changePage(page - 1)}
            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm ${
              page === 1
                ? 'cursor-not-allowed border-border bg-surface text-muted/60'
                : 'border-border bg-surface text-text hover:border-primary/60'
            }`}
          >
            <ChevronLeft className="h-4 w-4" /> Prev
          </button>

          {pageNumbers.map((number) => (
            <button
              key={number}
              type="button"
              onClick={() => changePage(number)}
              className={`h-9 min-w-9 rounded-lg border px-2 text-sm font-semibold ${
                number === page
                      ? 'border-transparent bg-primary text-[#0A0F1A]'
                    : 'border-border bg-surface text-text'
              }`}
            >
              {number}
            </button>
          ))}

          <button
            type="button"
            disabled={page === totalPages}
            onClick={() => changePage(page + 1)}
            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm ${
              page === totalPages
                ? 'cursor-not-allowed border-border bg-surface text-muted/60'
                : 'border-border bg-surface text-text hover:border-primary/60'
            }`}
          >
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </section>
      ) : null}

      <style jsx global>{`
        @keyframes pulse {
          0%,
          100% {
            opacity: 0.4;
          }
          50% {
            opacity: 0.8;
          }
        }

        .pulse {
          animation: pulse 1.5s ease-in-out infinite;
        }
      `}</style>
    </div>
  )
}
