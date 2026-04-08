'use client'

import { abbreviateAmount } from '@/lib/format'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AlertTriangle, FileText, Scale, UploadCloud, X } from 'lucide-react'
import { gsap } from '@/lib/gsap'
import ConfirmModal from '@/components/ui/ConfirmModal'
import { useDisputeCounts } from '@/hooks/useDisputeCounts'
import { useDisputes, type DisputeItem } from '@/hooks/useDisputes'
import { useDashboardStore } from '@/lib/dashboardStore'

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

const DISPUTE_STATUSES = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'escalated', label: 'Escalated' },
] as const

type SortType = 'newest' | 'oldest' | 'urgent'

type ActiveProject = {
  id: string
  title: string
  contractor_name: string | null
}

type MilestoneOption = {
  id: string
  title: string
  amount: number
  status: string
}

type UploadedEvidence = {
  name: string
  url: string
  type: string
  preview: string
}

const MAX_EVIDENCE_FILE_SIZE = 5 * 1024 * 1024

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const getRelativeTime = (iso: string) => {
  const ms = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(ms / (1000 * 60))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

const getHoursElapsed = (iso: string) => {
  const ms = Date.now() - new Date(iso).getTime()
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60)))
}

const getStatusBadgeClass = (status: string) => {
  switch (status) {
    case 'open':
      return 'bg-red/15 text-red border-red/30'
    case 'under_review':
      return 'bg-primary/15 text-primary border-primary/30'
    case 'resolved_builder':
    case 'resolved_contractor':
      return 'bg-green/15 text-green border-green/30'
    case 'escalated':
      return 'bg-violet-500/15 text-violet-300 border-violet-500/30'
    case 'withdrawn':
      return 'bg-slate-500/15 text-slate-300 border-slate-500/30'
    default:
      return 'bg-card text-muted border-border'
  }
}

const getStatusAccent = (status: string) => {
  switch (status) {
    case 'open':
      return '#EF4444'
    case 'under_review':
      return 'var(--primary)'
    case 'resolved_builder':
    case 'resolved_contractor':
      return '#22C55E'
    case 'escalated':
      return '#8B5CF6'
    case 'withdrawn':
      return '#6B7280'
    default:
      return 'var(--border)'
  }
}

const truncate = (text: string, max = 140) => {
  if (!text) return ''
  if (text.length <= max) return text
  return `${text.slice(0, max).trimEnd()}...`
}

const toSafeStatus = (statusFilter: string) => statusFilter

const mapTimeline = (status: string) => {
  if (status === 'open') return { completed: [0], current: 1, finalLabel: 'Resolved', finalColor: 'var(--muted)' }
  if (status === 'under_review') return { completed: [0, 1], current: 2, finalLabel: 'Resolved', finalColor: 'var(--muted)' }
  if (status === 'escalated') return { completed: [0, 1, 2], current: 3, finalLabel: 'Escalated', finalColor: '#8B5CF6' }
  if (status === 'resolved_builder' || status === 'resolved_contractor') {
    return { completed: [0, 1, 2, 3], current: null as number | null, finalLabel: 'Resolved', finalColor: '#22C55E' }
  }
  return { completed: [0], current: null as number | null, finalLabel: 'Withdrawn', finalColor: '#6B7280' }
}

async function uploadEvidenceFiles(clerkId: string, files: File[]) {
  const uploaded: UploadedEvidence[] = []

  for (const file of files) {
    if (file.size > MAX_EVIDENCE_FILE_SIZE) {
      throw new Error(`${file.name} exceeds 5MB limit`)
    }

    const form = new FormData()
    form.append('file', file)

    const res = await axios.post<{ url: string }>(`${API_BASE}/uploads/payment-proof`, form, {
      headers: authHeaders(clerkId),
    })

    uploaded.push({
      name: file.name,
      type: file.type,
      url: res.data.url,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : '',
    })
  }

  return uploaded
}

function DisputeTimeline({ status }: { status: string }) {
  const timeline = mapTimeline(status)
  const labels = ['Raised', 'Contractor Response', 'DROITS Review', timeline.finalLabel]

  return (
    <div className="pt-3">
      <div className="grid grid-cols-4 items-center gap-2">
        {labels.map((label, index) => {
          const isCompleted = timeline.completed.includes(index)
          const isCurrent = timeline.current === index
          const isFinalEscalated = status === 'escalated' && index === 3

          return (
            <div key={label} className="relative">
              {index < 3 && (
                <div className="absolute left-[calc(50%+12px)] top-3 h-px w-[calc(100%-4px)] border-t border-dashed border-border" />
              )}
              <div className="flex items-center gap-2">
                <span
                  className={`relative inline-flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold ${
                    isCompleted
                      ? 'border-primary bg-primary text-[#0B0F14]'
                      : isCurrent
                        ? 'border-primary text-primary'
                        : 'border-border text-muted'
                  }`}
                  style={isFinalEscalated ? { borderColor: '#8B5CF6', color: '#8B5CF6' } : undefined}
                >
                  {isCompleted ? '' : index + 1}
                  {isCurrent && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary animate-ping" />}
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-tight text-muted whitespace-pre-line">{label.replace(' ', '\n')}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function RaiseDisputeModal({
  isOpen,
  projects,
  initialProjectId,
  onClose,
  onSubmitted,
}: {
  isOpen: boolean
  projects: ActiveProject[]
  initialProjectId?: string | null
  onClose: () => void
  onSubmitted: () => void
}) {
  const { user } = useUser()
  const modalRef = useRef<HTMLDivElement>(null)
  const [projectId, setProjectId] = useState('')
  const [milestoneId, setMilestoneId] = useState('')
  const [milestones, setMilestones] = useState<MilestoneOption[]>([])
  const [loadingMilestones, setLoadingMilestones] = useState(false)
  const [description, setDescription] = useState('')
  const [evidence, setEvidence] = useState<UploadedEvidence[]>([])
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return

    const defaultProject = initialProjectId && projects.some((p) => p.id === initialProjectId)
      ? initialProjectId
      : projects[0]?.id || ''

    setProjectId(defaultProject)
    setMilestoneId('')
    setDescription('')
    setEvidence([])
    setError('')

    if (modalRef.current) {
      gsap.fromTo(modalRef.current, { scale: 0.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25, ease: 'back.out(1.7)' })
    }
  }, [isOpen, projects, initialProjectId])

  useEffect(() => {
    if (!isOpen || !projectId || !user?.id) return

    setLoadingMilestones(true)
    axios
      .get<{ milestones: MilestoneOption[] }>(`${API_BASE}/milestones/project/${projectId}`, {
        headers: authHeaders(user.id),
      })
      .then((res) => {
        const available = (res.data.milestones || []).filter((m) => m.status !== 'paid')
        setMilestones(available)
      })
      .catch((err: any) => {
        setMilestones([])
        setError(err?.response?.data?.error || 'Failed to load milestones')
      })
      .finally(() => setLoadingMilestones(false))
  }, [isOpen, projectId, user?.id])

  const closeWithAnimation = () => {
    if (!modalRef.current) {
      onClose()
      return
    }

    gsap.to(modalRef.current, {
      scale: 0.9,
      opacity: 0,
      duration: 0.2,
      ease: 'power1.in',
      onComplete: onClose,
    })
  }

  const handleFileInput = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''

    if (!selected.length || !user?.id) return
    if (evidence.length >= 5) {
      toast.error('You can upload up to 5 files only.')
      return
    }

    const remaining = 5 - evidence.length
    const files = selected.slice(0, remaining)

    setUploading(true)
    setError('')

    try {
      const uploaded = await uploadEvidenceFiles(user.id, files)
      setEvidence((prev) => [...prev, ...uploaded])
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Failed to upload evidence files')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async () => {
    if (!user?.id) return

    setError('')
    if (!projectId) return setError('Please select a project.')
    if (!milestoneId) return setError('Please select a milestone.')
    if (description.trim().length < 50) return setError('Description must be at least 50 characters.')

    setSubmitting(true)

    try {
      await axios.post(
        `${API_BASE}/disputes`,
        {
          project_id: projectId,
          milestone_id: milestoneId,
          description: description.trim(),
          evidence_urls: evidence.map((item) => item.url),
        },
        { headers: authHeaders(user.id) },
      )

      toast.success('Dispute submitted. DROITS team has been notified. ')
      closeWithAnimation()
      onSubmitted()
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to submit dispute.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  const selectedProject = projects.find((item) => item.id === projectId)
  const hasProjects = projects.length > 0

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div ref={modalRef} className="w-full max-w-[520px] rounded-2xl border border-border/70 bg-card p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-syne text-xl font-bold text-text">Raise a Dispute</h3>
          <button
            type="button"
            onClick={closeWithAnimation}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/70 text-muted hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 rounded-xl border border-red/30 bg-red/10 p-3" style={{ borderLeft: '4px solid #EF4444' }}>
          <p className="text-sm text-red leading-relaxed">
             Use disputes only when direct communication has failed. Raising a dispute freezes the associated milestone payment until resolution. All actions are permanently logged.
          </p>
        </div>

        {!hasProjects ? (
          <div className="rounded-xl border border-border/70 bg-surface p-4 text-sm text-muted">
            You have no active projects with contractors to dispute.
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-muted">Select Project *</label>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value)
                  setMilestoneId('')
                }}
                className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none focus:border-primary"
              >
                <option value="">Select a project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.title} {project.contractor_name ? `• ${project.contractor_name}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted">Select Milestone *</label>
              <select
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
                disabled={!projectId || loadingMilestones}
                className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none focus:border-primary disabled:opacity-60"
              >
                <option value="">{loadingMilestones ? 'Loading milestones...' : 'Select milestone'}</option>
                {milestones.map((milestone) => (
                  <option key={milestone.id} value={milestone.id}>
                    {milestone.title} • {formatINR(milestone.amount)} • {milestone.status}
                  </option>
                ))}
              </select>
              {selectedProject && !loadingMilestones && milestones.length === 0 && (
                <p className="mt-1 text-xs text-muted">No disputable milestones for this project.</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted">Describe the Issue *</label>
              <textarea
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 1000))}
                placeholder="Clearly describe what went wrong. e.g., The electrical wiring in rooms 3 and 4 was done incorrectly."
                className="w-full rounded-xl border border-border/70 bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary"
              />
              <p className="mt-1 text-right text-xs text-muted">{description.length}/1000</p>
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted">Upload Evidence (optional, strongly recommended)</label>
              <label className="flex cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-border bg-surface p-4 text-sm text-muted hover:border-primary/40">
                <UploadCloud className="mr-2 h-4 w-4" />
                {uploading ? 'Uploading...' : 'Add images/PDF (max 5 files, 5MB each)'}
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  className="hidden"
                  disabled={uploading || evidence.length >= 5}
                  onChange={handleFileInput}
                />
              </label>
              {!!evidence.length && (
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {evidence.map((item, index) => (
                    <div key={`${item.url}-${index}`} className="flex items-center gap-2 rounded-lg border border-border/70 bg-card p-2">
                      {item.preview ? (
                        <img src={item.preview} alt={item.name} className="h-10 w-10 rounded object-cover" />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded bg-surface text-muted"><FileText className="h-4 w-4" /></div>
                      )}
                      <p className="min-w-0 flex-1 truncate text-xs text-text">{item.name}</p>
                      <button
                        type="button"
                        onClick={() => setEvidence((prev) => prev.filter((_, i) => i !== index))}
                        className="rounded p-1 text-muted hover:bg-surface hover:text-text"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && <p className="rounded-lg border border-red/30 bg-red/10 px-3 py-2 text-xs text-red">{error}</p>}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2 border-t border-border/70 pt-4">
          <button
            type="button"
            onClick={closeWithAnimation}
            className="rounded-xl border border-border/70 px-4 py-2 text-sm text-muted hover:text-text"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!hasProjects || submitting || uploading}
            className="rounded-xl bg-red px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Submit Dispute'}
          </button>
        </div>
      </div>
    </div>
  )
}

function AddEvidenceModal({
  dispute,
  onClose,
  onSubmitted,
}: {
  dispute: DisputeItem
  onClose: () => void
  onSubmitted: () => void
}) {
  const { user } = useUser()
  const [message, setMessage] = useState('')
  const [evidence, setEvidence] = useState<UploadedEvidence[]>([])
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleFileInput = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''

    if (!selected.length || !user?.id) return
    const remaining = Math.max(0, 3 - evidence.length)
    if (!remaining) {
      toast.error('You can upload up to 3 files in one response.')
      return
    }

    setUploading(true)
    setError('')
    try {
      const uploaded = await uploadEvidenceFiles(user.id, selected.slice(0, remaining))
      setEvidence((prev) => [...prev, ...uploaded])
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Failed to upload evidence')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async () => {
    if (!user?.id) return
    if (message.trim().length < 20) {
      setError('Please add at least 20 characters to describe this evidence.')
      return
    }

    setSubmitting(true)
    setError('')

    try {
      await axios.post(
        `${API_BASE}/disputes/${dispute.id}/respond`,
        {
          message: message.trim(),
          evidence_urls: evidence.map((item) => item.url),
        },
        { headers: authHeaders(user.id) },
      )

      toast.success('Evidence added to dispute thread.')
      onClose()
      onSubmitted()
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to submit evidence.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border/70 bg-card p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-syne text-xl font-bold text-text">Add Evidence • #{dispute.short_id}</h3>
          <button type="button" onClick={onClose} className="rounded p-1 text-muted hover:bg-surface hover:text-text"><X className="h-4 w-4" /></button>
        </div>

        <textarea
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 1000))}
          placeholder="Add additional context for this evidence..."
          className="w-full rounded-xl border border-border/70 bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary"
        />
        <p className="mt-1 text-right text-xs text-muted">{message.length}/1000</p>

        <label className="mt-3 flex cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-border bg-surface p-4 text-sm text-muted hover:border-primary/40">
          <UploadCloud className="mr-2 h-4 w-4" />
          {uploading ? 'Uploading...' : 'Upload evidence (max 3 files)'}
          <input
            type="file"
            multiple
            accept="image/*,application/pdf"
            className="hidden"
            disabled={uploading || evidence.length >= 3}
            onChange={handleFileInput}
          />
        </label>

        {!!evidence.length && (
          <div className="mt-2 space-y-2">
            {evidence.map((item, index) => (
              <div key={`${item.url}-${index}`} className="flex items-center gap-2 rounded-lg border border-border/70 bg-surface p-2">
                <p className="min-w-0 flex-1 truncate text-xs text-text">{item.name}</p>
                <button
                  type="button"
                  onClick={() => setEvidence((prev) => prev.filter((_, i) => i !== index))}
                  className="rounded p-1 text-muted hover:text-text"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {error && <p className="mt-3 rounded-lg border border-red/30 bg-red/10 px-3 py-2 text-xs text-red">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-border/70 px-4 py-2 text-sm text-muted">Cancel</button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || uploading}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-[#0B0F14] disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Submit Response'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function BuilderDisputesPage() {
  const { user, isLoaded } = useUser()
  const searchParams = useSearchParams()
  const consumedAutoRaiseRef = useRef(false)

  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [projectFilter, setProjectFilter] = useState<string>(searchParams.get('project') || 'all')
  const [sort, setSort] = useState<SortType>('newest')
  const [page, setPage] = useState(1)

  const [activeProjects, setActiveProjects] = useState<ActiveProject[]>([])
  const [loadingActiveProjects, setLoadingActiveProjects] = useState(true)
  const [showRaiseModal, setShowRaiseModal] = useState(false)
  const [raiseInitialProjectId, setRaiseInitialProjectId] = useState<string | null>(searchParams.get('project'))

  const [evidenceTarget, setEvidenceTarget] = useState<DisputeItem | null>(null)
  const [withdrawTarget, setWithdrawTarget] = useState<DisputeItem | null>(null)
  const [withdrawing, setWithdrawing] = useState(false)

  const { counts, loading: countsLoading, refetch: refetchCounts } = useDisputeCounts()
  const { disputes, projects, total, totalPages, loading, error, refetch } = useDisputes({
    status: toSafeStatus(statusFilter),
    project_id: projectFilter,
    sort,
    page,
    limit: 10,
  })

  const { setOpenDisputes } = useDashboardStore()

  useEffect(() => {
    setOpenDisputes(counts.open)
  }, [counts.open, setOpenDisputes])

  useEffect(() => {
    if (!isLoaded || !user?.id) return

    setLoadingActiveProjects(true)
    axios
      .get<{ projects: ActiveProject[] }>(`${API_BASE}/projects/my?status=in_progress&limit=100`, {
        headers: authHeaders(user.id),
      })
      .then((res) => {
        const list = (res.data.projects || []).map((project: any) => ({
          id: String(project.id),
          title: String(project.title),
          contractor_name: project.contractor_name || null,
        }))
        setActiveProjects(list)
      })
      .catch(() => setActiveProjects([]))
      .finally(() => setLoadingActiveProjects(false))
  }, [isLoaded, user?.id])

  useEffect(() => {
    if (loading) return
    if (!disputes.length) return

    gsap.from('.dispute-card', {
      y: 20,
      opacity: 0,
      stagger: 0.08,
      duration: 0.4,
      ease: 'power2.out',
    })
  }, [disputes, loading])

  useEffect(() => {
    if (consumedAutoRaiseRef.current) return
    if (loadingActiveProjects) return

    const shouldAutoOpen = searchParams.get('raise') === '1'
    if (!shouldAutoOpen) return

    consumedAutoRaiseRef.current = true

    if (!activeProjects.length) return

    const candidateProject = searchParams.get('project')
    const selectedProject = candidateProject && activeProjects.some((project) => project.id === candidateProject)
      ? candidateProject
      : activeProjects[0].id

    setRaiseInitialProjectId(selectedProject)
    setShowRaiseModal(true)
  }, [activeProjects, loadingActiveProjects, searchParams])

  const hasFilters = useMemo(() => statusFilter !== 'all' || projectFilter !== 'all' || sort !== 'newest', [projectFilter, sort, statusFilter])

  const handleSubmitted = () => {
    refetch()
    refetchCounts()
  }

  const handleWithdraw = async () => {
    if (!withdrawTarget || !user?.id) return

    setWithdrawing(true)
    try {
      await axios.put(`${API_BASE}/disputes/${withdrawTarget.id}/withdraw`, {}, { headers: authHeaders(user.id) })
      toast.success('Dispute withdrawn successfully.')
      setWithdrawTarget(null)
      handleSubmitted()
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to withdraw dispute.')
    } finally {
      setWithdrawing(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-syne text-2xl font-bold text-text">Disputes</h2>
          <p className="text-sm text-muted">Manage and track all your project disputes</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setRaiseInitialProjectId(activeProjects[0]?.id || null)
            setShowRaiseModal(true)
          }}
          disabled={loadingActiveProjects || activeProjects.length === 0}
          className="rounded-xl border border-red/50 px-4 py-2 text-sm font-semibold text-red hover:bg-red/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Raise New Dispute
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-card p-4 md:grid-cols-4">
        {[
          { label: 'Open', value: counts.open, color: '#EF4444' },
          { label: 'Under Review', value: counts.under_review, color: 'var(--primary)' },
          { label: 'Resolved', value: counts.resolved, color: '#22C55E' },
          { label: 'Total', value: counts.total, color: 'var(--text)' },
        ].map((item, index) => (
          <div key={item.label} className={`px-2 ${index > 0 ? 'md:border-l md:border-border' : ''}`}>
            <p className="text-xs uppercase tracking-wide text-muted">{item.label}</p>
            <p className="text-2xl font-bold" style={{ color: item.color }}>{countsLoading ? '...' : item.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border/70 bg-card p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {DISPUTE_STATUSES.map((option) => {
              const isActive = statusFilter === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(option.value)
                    setPage(1)
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    isActive
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-card text-muted hover:text-text'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={projectFilter}
              onChange={(e) => {
                setProjectFilter(e.target.value)
                setPage(1)
              }}
              className="h-9 rounded-lg border border-border/70 bg-surface px-3 text-sm text-text outline-none"
            >
              <option value="all">All Projects</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>{project.title}</option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortType)
                setPage(1)
              }}
              className="h-9 rounded-lg border border-border/70 bg-surface px-3 text-sm text-text outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="urgent">Urgent First</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, idx) => (
            <div key={idx} className="rounded-xl border border-border/70 bg-card p-5">
              <div className="h-3 w-1/3 animate-pulse rounded bg-surface" />
              <div className="mt-3 h-6 w-2/3 animate-pulse rounded bg-surface" />
              <div className="mt-4 h-14 animate-pulse rounded bg-surface" />
              <div className="mt-4 h-10 animate-pulse rounded bg-surface" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red/30 bg-red/10 p-4 text-sm text-red"> {error}</div>
      ) : disputes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center">
          <Scale className="mx-auto h-12 w-12 text-muted" />
          <p className="mt-3 font-syne text-xl font-bold text-text">No disputes</p>
          <p className="mt-1 text-sm text-muted">
            {hasFilters ? 'No disputes match your filters.' : 'You have no disputes. Great job maintaining good relationships!'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all')
                setProjectFilter('all')
                setSort('newest')
                setPage(1)
              }}
              className="mt-3 rounded-lg border border-border/70 px-3 py-1.5 text-sm text-muted hover:text-text"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {disputes.map((dispute) => {
            const elapsedHours = getHoursElapsed(dispute.created_at)
            const isUrgent = dispute.status === 'open' && elapsedHours > 48
            const elapsedDays = Math.floor(elapsedHours / 24)

            return (
              <article
                key={dispute.id}
                className="dispute-card rounded-xl border border-border/70 bg-card p-5"
                style={{ borderLeft: `4px solid ${getStatusAccent(dispute.status)}` }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted">Dispute #{dispute.short_id}</p>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(dispute.status)}`}>
                      {dispute.status.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-muted">{getRelativeTime(dispute.created_at)}</p>
                </div>

                <div className="pt-2">
                  <p className="font-syne text-base font-bold text-text">Project: {dispute.project_title}</p>
                  {dispute.milestone_title && (
                    <p className="text-sm text-muted">• Milestone: {dispute.milestone_title}</p>
                  )}
                </div>

                <p className="pt-2 text-sm text-text/90">{truncate(dispute.description, 140)}</p>

                <DisputeTimeline status={dispute.status} />

                {isUrgent && (
                  <div className="mt-3 rounded-lg border border-red/30 bg-red/10 p-3 text-sm text-red">
                     This dispute has been open for {Math.max(2, elapsedDays)} days without contractor response. DROITS admin has been notified.
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                  <Link
                    href={`/builder/disputes/${dispute.id}`}
                    className="rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
                  >
                    View Full Thread →
                  </Link>

                  {dispute.status === 'open' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEvidenceTarget(dispute)}
                        className="rounded-lg border border-border/70 px-3 py-1.5 text-xs text-muted hover:text-text"
                      >
                        Add Evidence
                      </button>
                      <button
                        type="button"
                        onClick={() => setWithdrawTarget(dispute)}
                        className="rounded-lg border border-red/30 px-3 py-1.5 text-xs text-red hover:bg-red/10"
                      >
                        Withdraw Dispute
                      </button>
                    </>
                  )}

                  {(dispute.status === 'resolved_builder' || dispute.status === 'resolved_contractor') && dispute.resolution_notes && (
                    <p className="rounded-lg border border-green/30 bg-green/10 px-3 py-1.5 text-xs text-green">
                       Resolved: {truncate(dispute.resolution_notes, 60)}
                    </p>
                  )}
                </div>
              </article>
            )
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={page <= 1}
                className="rounded-lg border border-border/70 px-3 py-1.5 text-sm text-muted disabled:opacity-40"
              >
                Prev
              </button>
              <p className="text-sm text-muted">Page {page} of {Math.max(1, totalPages)} • {total} items</p>
              <button
                type="button"
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={page >= totalPages}
                className="rounded-lg border border-border/70 px-3 py-1.5 text-sm text-muted disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      <RaiseDisputeModal
        isOpen={showRaiseModal}
        projects={activeProjects}
        initialProjectId={raiseInitialProjectId}
        onClose={() => setShowRaiseModal(false)}
        onSubmitted={handleSubmitted}
      />

      {evidenceTarget && (
        <AddEvidenceModal
          dispute={evidenceTarget}
          onClose={() => setEvidenceTarget(null)}
          onSubmitted={() => {
            setEvidenceTarget(null)
            handleSubmitted()
          }}
        />
      )}

      <ConfirmModal
        isOpen={!!withdrawTarget}
        onCancel={() => setWithdrawTarget(null)}
        onConfirm={handleWithdraw}
        loading={withdrawing}
        title="Withdraw this dispute?"
        message="The frozen milestone payment will be released back to pending status. This action cannot be undone."
        confirmText="Confirm Withdrawal"
        variant="danger"
      />

      <style jsx global>{`
        @keyframes pulse-dot {
          0% { transform: scale(0.95); opacity: 0.65; }
          100% { transform: scale(1.1); opacity: 1; }
        }
      `}</style>
    </div>
  )
}
