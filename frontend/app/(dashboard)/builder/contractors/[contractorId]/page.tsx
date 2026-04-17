'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useParams } from 'next/navigation'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useUser } from '@clerk/nextjs'
import { gsap } from '@/lib/gsap'
import api from '@/lib/axios'
import { useContractorProfile } from '@/hooks/useContractorProfile'
import { abbreviateAmount, getAvatarColor, getInitials } from '@/lib/format'
import { FileText, Briefcase, Award, X, Building2, Factory, Hammer, House, Star } from 'lucide-react'

type TabKey = 'about' | 'work-history' | 'reviews' | 'certifications'

type WorkHistoryItem = {
  project_type: string
  city: string | null
  state: string | null
  approx_value: number
  status: string
  completed_date: string | null
  total_milestones: number
  completed_milestones: number
  rating_received: number | null
}

type ReviewItem = {
  id: string
  rating: number
  comment: string
  created_at: string
  reviewer_initial: string
  reviewer_city: string
  project_type: string
}

type CertificationsItem = {
  id: string
  file_name: string
  uploaded_at: string
  file_url?: string
}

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
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(date)
}

const projectTypeMeta: Record<string, { label: string; icon: typeof House }> = {
  residential: { label: 'Residential', icon: House },
  commercial: { label: 'Commercial', icon: Building2 },
  industrial: { label: 'Industrial', icon: Factory },
  renovation: { label: 'Renovation', icon: Hammer },
}

const renderRatingStars = (rating: number, starSizeClass = 'h-4 w-4') => {
  const clamped = Math.max(0, Math.min(5, Number.isFinite(rating) ? rating : 0))
  const rounded = Math.round(clamped)

  return (
    <div className="flex items-center gap-1" aria-label={`Rating ${clamped.toFixed(1)} out of 5`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className={`${starSizeClass} ${index < rounded ? 'fill-amber-400 text-amber-400' : 'text-amber-400/30'}`}
        />
      ))}
    </div>
  )
}

export default function ContractorProfilePage() {
  const params = useParams<{ contractorId: string }>()
  const contractorId = params?.contractorId
  const { user } = useUser()

  const { contractor, loading, error, refetch } = useContractorProfile(contractorId)

  const [activeTab, setActiveTab] = useState<TabKey>('about')

  const [history, setHistory] = useState<WorkHistoryItem[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)

  const [reviews, setReviews] = useState<ReviewItem[]>([])
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [reviewsError, setReviewsError] = useState<string | null>(null)
  const [reviewsPage, setReviewsPage] = useState(1)
  const [reviewsTotal, setReviewsTotal] = useState(0)
  const [reviewsTotalPages, setReviewsTotalPages] = useState(0)
  const [breakdown, setBreakdown] = useState<Record<number, number>>({ 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 })

  const [certifications, setCertifications] = useState<CertificationsItem[]>([])
  const [certsLoading, setCertsLoading] = useState(false)
  const [certsError, setCertsError] = useState<string | null>(null)

  const [inviteOpen, setInviteOpen] = useState(false)
  const [openProjects, setOpenProjects] = useState<OpenProject[]>([])
  const [projectsLoading, setProjectsLoading] = useState(false)
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [inviteMessage, setInviteMessage] = useState('')
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [isSendingInvite, setIsSendingInvite] = useState(false)

  const modalRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    gsap.fromTo('.profile-tab-content', { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' })
  }, [activeTab])

  const fetchWorkHistory = useCallback(async () => {
    if (!user?.id || !contractorId) return
    setHistoryLoading(true)
    setHistoryError(null)
    try {
      const response = await axios.get<{ history: WorkHistoryItem[] }>(`${API_BASE}/contractors/${contractorId}/work-history`, {
        headers: authHeaders(user.id),
      })
      setHistory(response.data.history || [])
    } catch (err: unknown) {
      setHistoryError(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to load work history')
    } finally {
      setHistoryLoading(false)
    }
  }, [contractorId, user?.id])

  const fetchReviews = useCallback(async (targetPage = 1, append = false) => {
    if (!user?.id || !contractorId) return
    setReviewsLoading(true)
    setReviewsError(null)

    try {
      const response = await axios.get<{
        reviews: ReviewItem[]
        total: number
        total_pages: number
        breakdown: Record<number, number>
      }>(`${API_BASE}/contractors/${contractorId}/reviews?page=${targetPage}&limit=5`, {
        headers: authHeaders(user.id),
      })

      setReviews((prev) => (append ? [...prev, ...(response.data.reviews || [])] : response.data.reviews || []))
      setReviewsTotal(response.data.total || 0)
      setReviewsTotalPages(response.data.total_pages || 0)
      setBreakdown(response.data.breakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 })
      setReviewsPage(targetPage)
    } catch (err: unknown) {
      setReviewsError(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to load reviews')
    } finally {
      setReviewsLoading(false)
    }
  }, [contractorId, user?.id])

  const fetchCertifications = useCallback(async () => {
    if (!user?.id || !contractorId) return
    setCertsLoading(true)
    setCertsError(null)

    try {
      const response = await axios.get<{ certifications: CertificationsItem[] }>(
        `${API_BASE}/contractors/${contractorId}/certifications`,
        { headers: authHeaders(user.id) },
      )
      setCertifications(response.data.certifications || [])
    } catch (err: unknown) {
      setCertsError(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to load certifications')
    } finally {
      setCertsLoading(false)
    }
  }, [contractorId, user?.id])

  useEffect(() => {
    if (activeTab === 'work-history' && history.length === 0 && !historyLoading) {
      fetchWorkHistory()
    }
  }, [activeTab, fetchWorkHistory, history.length, historyLoading])

  useEffect(() => {
    if (activeTab === 'reviews' && reviews.length === 0 && !reviewsLoading) {
      fetchReviews(1, false)
    }
  }, [activeTab, fetchReviews, reviews.length, reviewsLoading])

  useEffect(() => {
    if (activeTab === 'certifications' && certifications.length === 0 && !certsLoading) {
      fetchCertifications()
    }
  }, [activeTab, certifications.length, certsLoading, fetchCertifications])

  useEffect(() => {
    if (!inviteOpen) return
    gsap.fromTo(
      '.invite-modal',
      { scale: 0.9, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.25, ease: 'back.out(1.7)' },
    )
  }, [inviteOpen])

  const fetchOpenProjects = async () => {
    if (!user?.id) return
    setProjectsLoading(true)
    setInviteError(null)
    try {
      const response = await api.get<{ projects: OpenProject[] }>('/projects/my?status=open,funded&limit=100', {
        headers: authHeaders(user.id),
      })
      const projects = (response.data.projects || []).filter((project) => ['open', 'funded'].includes(project.status))
      setOpenProjects(projects)
    } catch {
      setInviteError('Failed to load your projects')
      setOpenProjects([])
    } finally {
      setProjectsLoading(false)
    }
  }

  const openInviteModal = async () => {
    setInviteOpen(true)
    setSelectedProjectId('')
    setInviteMessage('')
    setInviteError(null)
    await fetchOpenProjects()
  }

  const closeInviteModal = () => {
    if (!modalRef.current) {
      setInviteOpen(false)
      return
    }

    gsap.to('.invite-modal', {
      scale: 0.9,
      opacity: 0,
      duration: 0.2,
      onComplete: () => setInviteOpen(false),
    })
  }

  const sendInvite = async () => {
    if (!contractor || !selectedProjectId || !user?.id) return
    setIsSendingInvite(true)
    setInviteError(null)

    try {
      await api.post(
        `/contractors/${contractor.id}/invite`,
        {
          project_id: selectedProjectId,
          message: inviteMessage.trim() || undefined,
        },
        { headers: authHeaders(user.id) },
      )

      toast.success(`Invitation sent to ${contractor.full_name}! `)
      closeInviteModal()
    } catch (err: unknown) {
      setInviteError(axios.isAxiosError(err) ? err.response?.data?.error || err.message : 'Failed to send invitation')
    } finally {
      setIsSendingInvite(false)
    }
  }

  const canLoadMoreReviews = reviewsPage < reviewsTotalPages
  const canSendInvite = Boolean(selectedProjectId) && openProjects.length > 0 && !projectsLoading && !isSendingInvite

  const starRows = useMemo(() => {
    const total = reviewsTotal || 0
    return [5, 4, 3, 2, 1].map((star) => {
      const count = breakdown[star] || 0
      const width = total > 0 ? (count / total) * 100 : 0
      return { star, count, width }
    })
  }, [breakdown, reviewsTotal])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-72 rounded bg-border/80 pulse" />
        <div className="h-44 rounded-xl border border-border/70 bg-card pulse" />
        <div className="h-80 rounded-xl border border-border/70 bg-card pulse" />
      </div>
    )
  }

  if (error || !contractor) {
    return (
      <div className="rounded-xl border border-red/30 bg-red/10 p-4 text-sm text-red">
         {error || 'Contractor not found'} — <button type="button" className="underline" onClick={refetch}>Retry</button>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center gap-2 text-xs text-muted">
        <Link href="/builder" className="hover:text-text">Builder</Link>
        <span>/</span>
        <Link href="/builder/contractors" className="hover:text-text">Browse Contractors</Link>
        <span>/</span>
        <span className="text-text truncate max-w-[260px]">{contractor.full_name}</span>
      </div>

      <section className="rounded-xl border border-border/70 bg-card p-5 md:p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[auto_1fr_auto] lg:items-center">
          <div className="flex flex-col items-start gap-2">
            <div className="h-20 w-20 overflow-hidden rounded-full border border-border/70 bg-surface">
              {contractor.profile_photo_url ? (
                <Image src={contractor.profile_photo_url} alt={contractor.full_name} width={80} height={80} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-lg font-bold text-white" style={{ backgroundColor: getAvatarColor(contractor.full_name || 'Contractor') }}>
                  {getInitials(contractor.full_name || 'Contractor')}
                </div>
              )}
            </div>
            <span className="rounded-full border border-primary bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">DROITS VERIFIED</span>
          </div>

          <div>
            <h1 className="font-syne text-3xl font-bold text-text">{contractor.full_name}</h1>
            <p className="mt-1 text-sm text-muted"> {contractor.avg_rating.toFixed(1)} ({contractor.review_count} reviews) •  {contractor.city || '—'}, {contractor.state || '—'}</p>
            <p className="mt-1 text-sm text-muted">{contractor.total_projects} projects completed on DROITS</p>

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-border/70 bg-surface px-3 py-1 text-text"> Aadhaar Verified</span>
              <span className="rounded-full border border-border/70 bg-surface px-3 py-1 text-text"> GST: {contractor.gst_masked || 'Not provided'}</span>
              <span className="rounded-full border border-border/70 bg-surface px-3 py-1 text-text">{contractor.bocw_verified ? '' : ''} BOCW</span>
              <span className="rounded-full border border-border/70 bg-surface px-3 py-1 text-text">{contractor.insurance_verified ? '' : ''} Insurance</span>
            </div>
          </div>

          <div className="flex flex-col items-stretch gap-2">
            <button type="button" onClick={openInviteModal} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark">
              Invite to My Project →
            </button>
            <Link href="/builder/contractors" className="rounded-lg border border-border/70 px-4 py-2.5 text-center text-sm font-semibold text-text hover:border-primary/40">
              ← Back to Browse
            </Link>
          </div>
        </div>
      </section>

      <div className="border-b border-border/70">
        <div className="flex flex-wrap gap-5">
          {([
            ['about', 'About'],
            ['work-history', 'Work History'],
            ['reviews', 'Reviews'],
            ['certifications', 'Certifications'],
          ] as Array<[TabKey, string]>).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setActiveTab(key)} className={`border-b-2 pb-2 text-sm ${activeTab === key ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'about' && (
        <section className="profile-tab-content grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="space-y-6">
            <div className="rounded-xl border border-border/70 bg-card p-5">
              <h3 className="font-semibold text-text">Specializations</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {(contractor.specializations || []).length === 0 ? (
                  <p className="text-sm text-muted">No specializations listed</p>
                ) : (
                  contractor.specializations.map((skill) => (
                    <span key={skill} className="rounded-full border border-border/70 bg-surface px-3.5 py-1.5 text-[13px] text-text">{skill}</span>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-5">
              <h3 className="font-semibold text-text">About</h3>
              {contractor.bio ? (
                <p className="safe-text mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">{contractor.bio}</p>
              ) : (
                <p className="mt-2 text-sm italic text-muted">This contractor hasn&apos;t added a bio yet.</p>
              )}
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-5">
              <h3 className="font-semibold text-text">Performance Stats</h3>
              <div className="mt-3 space-y-2 text-sm">
                <p className="flex justify-between text-muted"><span>Projects Completed:</span><span className="text-text">{contractor.total_projects}</span></p>
                <p className="flex justify-between text-muted"><span>On-Time Rate:</span><span className="text-text">{contractor.on_time_rate}%</span></p>
                <p className="flex justify-between text-muted"><span>Total Value Handled:</span><span className="text-text">{abbreviateAmount(contractor.total_value_handled || 0)}</span></p>
                <p className="flex justify-between text-muted"><span>Repeat Client Rate:</span><span className="text-text">{contractor.repeat_rate}%</span></p>
                <p className="flex justify-between text-muted"><span>Member Since:</span><span className="text-text">{formatMonthYear(contractor.created_at)}</span></p>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-xl border border-border/70 bg-card p-5">
              <h3 className="font-semibold text-text">Availability</h3>
              <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${contractor.available_for_work ? 'bg-green' : 'bg-red'}`} />
                {contractor.available_for_work ? 'Available for new projects' : 'Currently at full capacity'}
              </p>
              <p className="mt-2 text-sm text-muted">Working on {contractor.active_projects || 0} active project(s) currently</p>
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-5">
              <h3 className="font-semibold text-text">Response Rate</h3>
              <p className="mt-3 text-4xl font-bold text-text">{contractor.response_rate || 100}%</p>
              <p className="mt-1 text-sm text-muted">Typically responds within 24 hours</p>
              <p className="mt-4 text-sm text-muted"> Contact details are shared only after both parties agree to work together on a project.</p>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'work-history' && (
        <section className="profile-tab-content rounded-xl border border-border/70 bg-card p-5">
          {historyLoading ? (
            <p className="text-sm text-muted">Loading work history...</p>
          ) : historyError ? (
            <div className="text-sm text-red">{historyError} <button type="button" onClick={fetchWorkHistory} className="underline">Retry</button></div>
          ) : history.length === 0 ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
              <FileText className="h-10 w-10 text-muted" />
              <p className="mt-3 text-lg font-semibold text-text">No completed projects on DROITS yet</p>
              <p className="mt-1 text-sm text-muted">This contractor is new to the platform.</p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[780px] text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-left text-xs uppercase tracking-wide text-muted">
                      <th className="py-2 pr-3">Project Type</th>
                      <th className="py-2 pr-3">Location</th>
                      <th className="py-2 pr-3">Approx Value</th>
                      <th className="py-2 pr-3">Milestones</th>
                      <th className="py-2 pr-3">Completed</th>
                      <th className="py-2">Rating Received</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((item, index) => {
                      const meta = projectTypeMeta[item.project_type] || { label: item.project_type, icon: Briefcase }
                      const Icon = meta.icon
                      return (
                        <tr key={`${item.project_type}-${index}`} className="border-b border-border/70 text-text">
                          <td className="py-2 pr-3"><span className="inline-flex items-center gap-1"><Icon className="h-3.5 w-3.5" /> {meta.label}</span></td>
                          <td className="py-2 pr-3">{item.city || '—'}, {item.state || '—'}</td>
                          <td className="py-2 pr-3">{abbreviateAmount(item.approx_value || 0)}</td>
                          <td className="py-2 pr-3">{item.completed_milestones}/{item.total_milestones} </td>
                          <td className="py-2 pr-3">{formatMonthYear(item.completed_date)}</td>
                          <td className="py-2">{item.rating_received ? `${item.rating_received.toFixed(1)}` : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {history.map((item, index) => {
                  const meta = projectTypeMeta[item.project_type] || { label: item.project_type, icon: Briefcase }
                  const Icon = meta.icon
                  return (
                    <div key={`${item.project_type}-${index}`} className="rounded-xl border border-border/70 bg-surface p-4 text-sm">
                      <p className="font-semibold text-text"><span className="inline-flex items-center gap-1"><Icon className="h-3.5 w-3.5" /> {meta.label}</span></p>
                      <p className="mt-1 text-muted">{item.city || '—'}, {item.state || '—'}</p>
                      <p className="mt-1 text-muted">Value: <span className="text-text">{abbreviateAmount(item.approx_value || 0)}</span></p>
                      <p className="mt-1 text-muted">Milestones: <span className="text-text">{item.completed_milestones}/{item.total_milestones} </span></p>
                      <p className="mt-1 text-muted">Completed: <span className="text-text">{formatMonthYear(item.completed_date)}</span></p>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === 'reviews' && (
        <section className="profile-tab-content space-y-5">
          <div className="rounded-xl border border-border/70 bg-card p-5">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <p className="font-syne text-5xl font-bold text-text">{contractor.avg_rating.toFixed(1)}</p>
                <div className="mt-2 flex items-center gap-2">
                  {renderRatingStars(contractor.avg_rating, 'h-5 w-5')}
                  <span className="text-xs font-semibold text-muted">{contractor.avg_rating.toFixed(1)}/5</span>
                </div>
                <p className="mt-1 text-sm text-muted">{contractor.review_count} reviews</p>
              </div>

              <div className="space-y-2">
                {starRows.map((row) => (
                  <div key={row.star} className="flex items-center gap-2 text-xs">
                    <span className="w-5 text-muted">{row.star}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${row.width}%` }} />
                    </div>
                    <span className="w-10 text-right text-muted">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {reviewsLoading && reviews.length === 0 ? (
            <p className="text-sm text-muted">Loading reviews...</p>
          ) : reviewsError ? (
            <div className="text-sm text-red">{reviewsError} <button type="button" onClick={() => fetchReviews(1, false)} className="underline">Retry</button></div>
          ) : reviews.length === 0 ? (
            <div className="rounded-xl border border-border/70 bg-card p-8 text-center text-sm text-muted">No reviews yet. Be the first to work with this contractor!</div>
          ) : (
            <>
              <div className="space-y-3">
                {reviews.map((review) => (
                  <article key={review.id} className="rounded-xl border border-border/70 bg-card p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {renderRatingStars(review.rating)}
                        <span className="text-xs font-semibold text-muted">{review.rating.toFixed(1)}</span>
                      </div>
                      <p className="text-xs text-muted">{formatMonthYear(review.created_at)}</p>
                    </div>
                    <p className="safe-text mt-2 text-sm text-text">&quot;{review.comment}&quot;</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs italic text-muted">— {review.reviewer_initial}. {review.reviewer_city || 'City'}</p>
                      {review.project_type && <span className="rounded-full border border-border/70 bg-surface px-2 py-1 text-[11px] text-muted">{review.project_type}</span>}
                    </div>
                  </article>
                ))}
              </div>

              {canLoadMoreReviews && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={reviewsLoading}
                    onClick={() => fetchReviews(reviewsPage + 1, true)}
                    className="rounded-lg border border-border/70 px-4 py-2 text-sm font-semibold text-text disabled:opacity-50"
                  >
                    {reviewsLoading ? 'Loading...' : 'Load More Reviews'}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {activeTab === 'certifications' && (
        <section className="profile-tab-content rounded-xl border border-border/70 bg-card p-5">
          {certsLoading ? (
            <p className="text-sm text-muted">Loading certifications...</p>
          ) : certsError ? (
            <div className="text-sm text-red">{certsError} <button type="button" onClick={fetchCertifications} className="underline">Retry</button></div>
          ) : certifications.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
              <Award className="h-10 w-10 text-muted" />
              <p className="mt-3 text-sm text-muted">No certification documents uploaded yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {certifications.map((item) => (
                <article key={item.id} className="rounded-xl border border-border/70 bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-text">{item.file_name || 'Certification Document'}</p>
                      <p className="mt-1 text-xs text-muted">Uploaded {formatMonthYear(item.uploaded_at)}</p>
                    </div>
                    {item.file_url ? (
                      <a href={item.file_url} target="_blank" rel="noreferrer" className="rounded-lg border border-border/70 px-3 py-1.5 text-xs text-text">View</a>
                    ) : (
                      <button type="button" disabled className="rounded-lg border border-border/70 px-3 py-1.5 text-xs text-muted">View</button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={(event) => { if (event.target === event.currentTarget) closeInviteModal() }}>
          <div ref={modalRef} className="invite-modal w-full max-w-[480px] rounded-2xl border border-border/70 bg-card p-5">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-syne text-xl font-bold text-text">Invite {contractor.full_name} to a Project</h3>
              <button type="button" onClick={closeInviteModal} className="rounded-full border border-border/70 p-1.5 text-muted hover:text-text">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-border/70 bg-surface p-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 overflow-hidden rounded-full border border-border/70 bg-card">
                  {contractor.profile_photo_url ? (
                    <Image src={contractor.profile_photo_url} alt={contractor.full_name} width={40} height={40} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: getAvatarColor(contractor.full_name || 'Contractor') }}>
                      {getInitials(contractor.full_name || 'Contractor')}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text">{contractor.full_name}</p>
                  <p className="text-xs text-muted"> {contractor.avg_rating.toFixed(1)} •  {contractor.city || '—'}</p>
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
                <p className="text-sm text-muted">You have no open projects. <Link href="/builder/projects/new" className="font-semibold text-primary">Post a New Project →</Link></p>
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
              <button type="button" onClick={closeInviteModal} className="rounded-lg border border-border/70 px-4 py-2 text-sm font-semibold text-text">Cancel</button>
              <button type="button" disabled={!canSendInvite} onClick={sendInvite} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45">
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
