'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useUser } from '@clerk/nextjs'
import { gsap } from '@/lib/gsap'
import { Search, Star, MapPin, X } from 'lucide-react'
import { useContractors, type ContractorCard } from '@/hooks/useContractors'
import { abbreviateAmount, getAvatarColor, getInitials } from '@/lib/format'

const SPECIALIZATION_OPTIONS = [
  'All Skills',
  'Civil Engineering',
  'Plumbing',
  'Electrical Work',
  'Masonry',
  'Carpentry',
  'Interior Design',
  'Structural Engineering',
  'MEP Engineering',
  'Painting',
  'Waterproofing',
  'Tiling',
  'HVAC',
] as const

type SortOption = 'rating' | 'projects' | 'newest'
type RatingOption = 'any' | '3' | '4' | '4.5'

type OpenProject = {
  id: string
  title: string
  status: string
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})

const formatMonthYear = (value?: string | null) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(date)
}

const onTimeColorClass = (rate: number) => {
  if (rate > 80) return 'text-green'
  if (rate >= 60) return 'text-orange-400'
  return 'text-red'
}

export default function BuilderContractorsPage() {
  const { user } = useUser()

  const [searchInput, setSearchInput] = useState('')
  const [searchValue, setSearchValue] = useState('')
  const [city, setCity] = useState('all')
  const [specialization, setSpecialization] = useState('all')
  const [minRating, setMinRating] = useState<RatingOption>('any')
  const [sort, setSort] = useState<SortOption>('rating')
  const [gstOnly, setGstOnly] = useState(false)
  const [insuranceOnly, setInsuranceOnly] = useState(false)
  const [page, setPage] = useState(1)

  const [inviteContractor, setInviteContractor] = useState<ContractorCard | null>(null)
  const [openProjects, setOpenProjects] = useState<OpenProject[]>([])
  const [projectsLoading, setProjectsLoading] = useState(false)
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [inviteMessage, setInviteMessage] = useState('')
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [isSendingInvite, setIsSendingInvite] = useState(false)

  const hasInitialAnimated = useRef(false)
  const shouldRefreshAnimation = useRef(false)
  const modalRef = useRef<HTMLDivElement | null>(null)
  const cardsGridRef = useRef<HTMLDivElement | null>(null)

  const { contractors, cities, total, totalPages, loading, error, refetch } = useContractors({
    search: searchValue,
    city,
    specialization,
    min_rating: minRating,
    gst_only: gstOnly,
    insurance_only: insuranceOnly,
    sort,
    page,
  })

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchValue(searchInput.trim())
      setPage(1)
    }, 400)

    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    shouldRefreshAnimation.current = true
  }, [city, specialization, minRating, sort, gstOnly, insuranceOnly, page])

  useEffect(() => {
    if (loading || contractors.length === 0) return

    const cards = cardsGridRef.current?.querySelectorAll<HTMLElement>('.contractor-card')
    if (!cards || cards.length === 0) return

    gsap.killTweensOf(cards)
    gsap.set(cards, { clearProps: 'transform' })

    if (!hasInitialAnimated.current) {
      gsap.fromTo(
        cards,
        { y: 24 },
        {
          y: 0,
          duration: 0.4,
          stagger: 0.07,
          ease: 'power2.out',
          delay: 0.05,
          overwrite: 'auto',
          clearProps: 'transform',
        },
      )
      hasInitialAnimated.current = true
      shouldRefreshAnimation.current = false
      return
    }

    if (shouldRefreshAnimation.current) {
      gsap.fromTo(
        cards,
        { y: 16 },
        {
          y: 0,
          duration: 0.35,
          stagger: 0.06,
          ease: 'power2.out',
          overwrite: 'auto',
          clearProps: 'transform',
        },
      )
      shouldRefreshAnimation.current = false
      return
    }

    gsap.set(cards, { y: 0, clearProps: 'transform' })
  }, [contractors, loading])

  useEffect(() => {
    if (!inviteContractor || !modalRef.current) return
    gsap.fromTo(
      modalRef.current,
      { scale: 0.9, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.25, ease: 'back.out(1.7)' },
    )
  }, [inviteContractor])

  const clearAllFilters = () => {
    setSearchInput('')
    setSearchValue('')
    setCity('all')
    setSpecialization('all')
    setMinRating('any')
    setSort('rating')
    setGstOnly(false)
    setInsuranceOnly(false)
    setPage(1)
  }

  const closeInviteModal = () => {
    if (!modalRef.current) {
      setInviteContractor(null)
      setInviteError(null)
      setInviteMessage('')
      setSelectedProjectId('')
      return
    }

    gsap.to(modalRef.current, {
      scale: 0.9,
      opacity: 0,
      duration: 0.2,
      onComplete: () => {
        setInviteContractor(null)
        setInviteError(null)
        setInviteMessage('')
        setSelectedProjectId('')
      },
    })
  }

  const fetchOpenProjects = async () => {
    if (!user?.id) return
    setProjectsLoading(true)
    setInviteError(null)

    try {
      const response = await axios.get<{ projects: OpenProject[] }>(
        `${API_BASE}/projects/my?status=open,funded&limit=100`,
        { headers: authHeaders(user.id) },
      )

      const projects = (response.data.projects || []).filter((project) => ['open', 'funded'].includes(project.status))
      setOpenProjects(projects)
    } catch {
      setInviteError('Failed to load your projects')
      setOpenProjects([])
    } finally {
      setProjectsLoading(false)
    }
  }

  const handleInviteClick = async (contractor: ContractorCard) => {
    setInviteContractor(contractor)
    await fetchOpenProjects()
  }

  const submitInvite = async () => {
    if (!inviteContractor || !selectedProjectId || !user?.id) return

    setIsSendingInvite(true)
    setInviteError(null)

    try {
      await axios.post(
        `${API_BASE}/contractors/${inviteContractor.id}/invite`,
        {
          project_id: selectedProjectId,
          message: inviteMessage.trim() || undefined,
        },
        { headers: authHeaders(user.id) },
      )

      toast.success(`Invitation sent to ${inviteContractor.full_name}! `)
      closeInviteModal()
    } catch (err: unknown) {
      setInviteError(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to send invitation')
    } finally {
      setIsSendingInvite(false)
    }
  }

  const paginationButtons = useMemo(() => {
    if (totalPages <= 1) return [] as number[]
    const pages = new Set<number>([1, totalPages, page - 1, page, page + 1])
    return Array.from(pages).filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b)
  }, [page, totalPages])

  const canSendInvite = selectedProjectId && !projectsLoading && openProjects.length > 0 && !isSendingInvite

  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center gap-2 text-xs text-muted">
        <Link href="/builder" className="hover:text-text">Builder</Link>
        <span>/</span>
        <span className="text-text">Browse Contractors</span>
      </div>

      <section className="rounded-xl border border-border/70 bg-card p-4 md:p-5">
        <h1 className="font-syne text-3xl font-bold text-text">Browse Contractors</h1>
        <p className="mt-1 text-sm text-muted">All contractors are Aadhaar + GST verified by DROITS</p>
      </section>

      <section className="rounded-xl border border-border/70 bg-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value)
                setPage(1)
              }}
              placeholder="Search by name, skill, or city..."
              className="w-full rounded-xl border border-border/70 bg-surface py-2.5 pl-10 pr-3 text-sm text-text outline-none focus:border-primary"
            />
          </div>

          <select
            value={city}
            onChange={(event) => {
              setCity(event.target.value)
              setPage(1)
            }}
            className="min-w-[130px] rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
          >
            <option value="all">All Cities</option>
            {cities.map((cityOption) => (
              <option key={cityOption} value={cityOption}>{cityOption}</option>
            ))}
          </select>

          <select
            value={specialization}
            onChange={(event) => {
              const value = event.target.value
              setSpecialization(value === 'All Skills' ? 'all' : value)
              setPage(1)
            }}
            className="min-w-[150px] rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
          >
            {SPECIALIZATION_OPTIONS.map((skill) => (
              <option key={skill} value={skill === 'All Skills' ? 'all' : skill}>{skill}</option>
            ))}
          </select>

          <select
            value={minRating}
            onChange={(event) => {
              setMinRating(event.target.value as RatingOption)
              setPage(1)
            }}
            className="min-w-[140px] rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
          >
            <option value="any">Any Rating</option>
            <option value="3">3 and above</option>
            <option value="4">4 and above</option>
            <option value="4.5">4.5 and above</option>
          </select>

          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as SortOption)
              setPage(1)
            }}
            className="min-w-[140px] rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
          >
            <option value="rating">Highest Rated</option>
            <option value="projects">Most Projects</option>
            <option value="newest">Newest Member</option>
          </select>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setGstOnly((value) => !value)
                setPage(1)
              }}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                gstOnly
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-card text-muted hover:text-text'
              }`}
            >
               GST Only
            </button>
            <button
              type="button"
              onClick={() => {
                setInsuranceOnly((value) => !value)
                setPage(1)
              }}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                insuranceOnly
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-card text-muted hover:text-text'
              }`}
            >
               Insurance
            </button>
          </div>
        </div>

        <p className="mt-3 text-sm text-muted">Showing <span className="font-semibold text-text">{total}</span> verified contractors</p>
      </section>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <article key={index} className="rounded-xl border border-border/70 bg-card p-5 skeleton-card">
              <div className="flex items-start gap-3">
                <div className="h-12 w-12 rounded-full bg-surface pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/3 rounded bg-surface pulse" />
                  <div className="h-3 w-1/2 rounded bg-surface pulse" />
                  <div className="h-3 w-1/3 rounded bg-surface pulse" />
                </div>
              </div>
              <div className="mt-4 h-3 w-1/3 rounded bg-surface pulse" />
              <div className="mt-2 flex gap-2">
                <div className="h-6 w-20 rounded-full bg-surface pulse" />
                <div className="h-6 w-24 rounded-full bg-surface pulse" />
                <div className="h-6 w-16 rounded-full bg-surface pulse" />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="h-10 rounded bg-surface pulse" />
                <div className="h-10 rounded bg-surface pulse" />
                <div className="h-10 rounded bg-surface pulse" />
              </div>
              <div className="mt-4 flex gap-2">
                <div className="h-8 flex-1 rounded bg-surface pulse" />
                <div className="h-8 flex-1 rounded bg-surface pulse" />
              </div>
            </article>
          ))}
        </div>
      ) : error ? (
        <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-border/70 bg-card text-center">
          <p className="text-5xl"></p>
          <p className="mt-2 text-lg font-semibold text-text">Failed to load contractors</p>
          <p className="mt-1 text-sm text-muted">Please check your connection and try again.</p>
          <button
            type="button"
            onClick={refetch}
            className="mt-4 rounded-lg border border-border/70 px-4 py-2 text-sm font-semibold text-text hover:border-primary/40"
          >
            Retry
          </button>
        </div>
      ) : contractors.length === 0 ? (
        <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-border/70 bg-card text-center">
          <p className="text-5xl"></p>
          <p className="mt-2 text-lg font-semibold text-text">No contractors found</p>
          <p className="mt-1 text-sm text-muted">Try adjusting your search or filters.</p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="mt-4 rounded-lg border border-border/70 px-4 py-2 text-sm font-semibold text-text hover:border-primary/40"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <>
          <div ref={cardsGridRef} className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {contractors.map((contractor) => {
              const skills = contractor.specializations || []
              const latestReview = contractor.latest_review

              return (
                <article
                  key={contractor.id}
                  className="contractor-card rounded-xl border border-border/70 bg-card transition-all duration-200 hover:-translate-y-[3px] hover:border-primary/40"
                >
                  <div className="flex items-start gap-3 p-5 pb-0">
                    <div className="h-12 w-12 overflow-hidden rounded-full border border-border/70 bg-surface">
                      {contractor.profile_photo_url ? (
                        <Image
                          src={contractor.profile_photo_url}
                          alt={contractor.full_name}
                          width={48}
                          height={48}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-full w-full items-center justify-center text-sm font-bold text-white"
                          style={{ backgroundColor: getAvatarColor(contractor.full_name || 'Contractor') }}
                        >
                          {getInitials(contractor.full_name || 'Contractor')}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-syne text-base font-bold text-text">{contractor.full_name}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        <span className="text-text">{contractor.rating.toFixed(1)}</span>
                        <span>({contractor.review_count} reviews)</span>
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                        <MapPin className="h-3.5 w-3.5" />
                        {contractor.city || '—'}, {contractor.state || '—'}
                      </p>
                    </div>

                    <span className="rounded-full border border-primary px-2 py-1 text-[11px] font-semibold text-primary bg-primary/10 whitespace-nowrap"> VERIFIED</span>
                  </div>

                  <div className="px-5 pt-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted">Specializations</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {skills.slice(0, 3).map((skill) => (
                        <span key={skill} className="rounded-full border border-border/70 bg-surface px-2.5 py-1 text-[11px] text-muted">
                          {skill}
                        </span>
                      ))}
                      {skills.length > 3 && (
                        <span className="rounded-full border border-border/70 bg-surface px-2.5 py-1 text-[11px] text-muted">+{skills.length - 3} more</span>
                      )}
                      {skills.length === 0 && <span className="text-xs text-muted">No skills listed</span>}
                    </div>
                  </div>

                  <div className="px-5 pt-3">
                    <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-border/70">
                      <div className="p-2 text-center">
                        <p className="text-base font-bold text-text">{contractor.total_projects}</p>
                        <p className="text-[10px] text-muted">Projects</p>
                      </div>
                      <div className="border-x border-border p-2 text-center">
                        <p className={`text-base font-bold ${onTimeColorClass(contractor.on_time_rate)}`}>{contractor.on_time_rate}%</p>
                        <p className="text-[10px] text-muted">On-Time</p>
                      </div>
                      <div className="p-2 text-center">
                        <p className="text-base font-bold text-text">{abbreviateAmount(contractor.total_value_handled || 0)}</p>
                        <p className="text-[10px] text-muted">Total Value</p>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pt-2">
                    <div className="flex flex-wrap items-center gap-3 text-[10px]">
                      <span className={contractor.gst_verified ? 'text-green' : 'text-muted'}> GST</span>
                      <span className={contractor.aadhaar_verified ? 'text-green' : 'text-muted'}> Aadhaar</span>
                      <span className={contractor.bocw_verified ? 'text-green' : 'text-muted'}> BOCW</span>
                      <span className={contractor.insurance_verified ? 'text-green' : 'text-muted'}> Insurance</span>
                    </div>
                  </div>

                  {latestReview && latestReview.comment && (
                    <div className="px-5 pt-3">
                      <p className="text-xs italic text-muted">
                        &quot;{latestReview.comment.slice(0, 90)}{latestReview.comment.length > 90 ? '...' : ''}&quot; — {latestReview.reviewer_first_name}, {formatMonthYear(latestReview.created_at)}
                      </p>
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-2 border-t border-border/70 px-5 py-3">
                    <Link
                      href={`/builder/contractors/${contractor.id}`}
                      className="flex-1 rounded-lg border border-border/70 px-3 py-2 text-center text-[13px] font-semibold text-text hover:border-primary/40"
                    >
                      View Profile
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleInviteClick(contractor)}
                      className="flex-1 rounded-lg bg-primary px-3 py-2 text-[13px] font-semibold text-white hover:bg-primary-dark"
                    >
                      Invite to Project →
                    </button>
                  </div>
                </article>
              )
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                className="rounded-lg border border-border/70 px-3 py-1.5 text-sm text-text disabled:opacity-40"
              >
                ← Prev
              </button>

              {paginationButtons.map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  onClick={() => setPage(pageNumber)}
                  className={`min-w-9 rounded-lg border px-3 py-1.5 text-sm ${
                    pageNumber === page
                      ? 'border-primary bg-primary text-white'
                      : 'border-border text-text hover:border-primary/40'
                  }`}
                >
                  {pageNumber}
                </button>
              ))}

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                className="rounded-lg border border-border/70 px-3 py-1.5 text-sm text-text disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}

      {inviteContractor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeInviteModal()
          }}
        >
          <div ref={modalRef} className="invite-modal w-full max-w-[480px] rounded-2xl border border-border/70 bg-card p-5">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-syne text-xl font-bold text-text">Invite {inviteContractor.full_name} to a Project</h3>
              <button
                type="button"
                onClick={closeInviteModal}
                className="rounded-full border border-border/70 p-1.5 text-muted hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-border/70 bg-surface p-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 overflow-hidden rounded-full border border-border/70 bg-card">
                  {inviteContractor.profile_photo_url ? (
                    <Image src={inviteContractor.profile_photo_url} alt={inviteContractor.full_name} width={40} height={40} className="h-full w-full object-cover" />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center text-xs font-bold text-white"
                      style={{ backgroundColor: getAvatarColor(inviteContractor.full_name || 'Contractor') }}
                    >
                      {getInitials(inviteContractor.full_name || 'Contractor')}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text">{inviteContractor.full_name}</p>
                  <p className="text-xs text-muted"> {inviteContractor.rating.toFixed(1)} •  {inviteContractor.city || '—'}</p>
                </div>
                <span className="rounded-full border border-primary bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">DROITS Verified </span>
              </div>
            </div>

            <div className="my-4 border-t border-border/70" />

            <div className="space-y-3">
              <label className="block text-sm font-semibold text-text">Select Project *</label>
              <select
                value={selectedProjectId}
                onChange={(event) => setSelectedProjectId(event.target.value)}
                disabled={projectsLoading || openProjects.length === 0}
                className="w-full rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm text-text outline-none disabled:opacity-50"
              >
                <option value="">Select an open project</option>
                {openProjects.map((project) => (
                  <option key={project.id} value={project.id}>{project.title} ({project.status})</option>
                ))}
              </select>

              {projectsLoading && <p className="text-xs text-muted">Loading projects...</p>}

              {!projectsLoading && openProjects.length === 0 && (
                <p className="text-sm text-muted">
                  You have no open projects.{' '}
                  <Link href="/builder/projects/new" className="font-semibold text-primary">Post a New Project →</Link>
                </p>
              )}
            </div>

            <div className="mt-4 space-y-2">
              <label className="block text-sm font-semibold text-text">Personal Message (optional)</label>
              <textarea
                rows={3}
                maxLength={300}
                value={inviteMessage}
                onChange={(event) => setInviteMessage(event.target.value.slice(0, 300))}
                placeholder="Tell the contractor why you think they're a good fit for your project..."
                className="w-full rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
              />
              <p className="text-right text-xs text-muted">{inviteMessage.length}/300</p>
            </div>

            {inviteError && <p className="mt-3 text-sm text-red">{inviteError}</p>}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeInviteModal}
                className="rounded-lg border border-border/70 px-4 py-2 text-sm font-semibold text-text"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canSendInvite}
                onClick={submitInvite}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isSendingInvite ? 'Sending...' : 'Send Invitation →'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        .pulse {
          animation: contractorPulse 1.4s ease-in-out infinite;
        }
        @keyframes contractorPulse {
          0%, 100% { opacity: 0.45; }
          50% { opacity: 0.85; }
        }
      `}</style>
    </div>
  )
}
