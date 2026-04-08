'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AlertTriangle, FileText, MessageSquare, UploadCloud } from 'lucide-react'
import { gsap } from '@/lib/gsap'

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})
const MAX_EVIDENCE_FILE_SIZE = 5 * 1024 * 1024

type DisputeResponseEntry = {
  id: string
  dispute_id: string
  author_id: string
  author_role: 'builder' | 'contractor' | 'admin'
  message: string
  evidence_urls: string[]
  created_at: string
  author?: {
    id?: string
    full_name?: string
    role?: string
    profile_photo_url?: string | null
  } | null
}

type DisputeDetail = {
  id: string
  short_id: string
  status: 'open' | 'under_review' | 'resolved_builder' | 'resolved_contractor' | 'escalated' | 'withdrawn'
  description: string
  evidence_urls: string[]
  resolution_notes: string | null
  resolved_at: string | null
  created_at: string
  milestone_title: string | null
  milestone_amount: number | null
  project_title: string
  contractor_name: string | null
  responses: DisputeResponseEntry[]
}

type UploadedEvidence = {
  name: string
  url: string
  type: string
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

const formatDate = (value: string) => {
  const date = new Date(value)
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const getHoursElapsed = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60)))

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
    })
  }

  return uploaded
}

export default function ContractorDisputeDetailPage() {
  const params = useParams<{ id: string }>()
  const { user } = useUser()
  const responseSectionRef = useRef<HTMLDivElement>(null)

  const disputeId = String(params?.id || '')

  const [dispute, setDispute] = useState<DisputeDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [message, setMessage] = useState('')
  const [evidence, setEvidence] = useState<UploadedEvidence[]>([])
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const fetchDispute = useCallback(async () => {
    if (!user?.id || !disputeId) return
    setLoading(true)
    setError(null)

    try {
      const res = await axios.get<DisputeDetail>(`${API_BASE}/disputes/${disputeId}`, {
        headers: authHeaders(user.id),
      })

      setDispute(res.data)
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? String(err.response?.data?.error || 'Failed to load dispute')
        : 'Failed to load dispute'
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [disputeId, user?.id])

  useEffect(() => {
    fetchDispute()
  }, [fetchDispute])

  useEffect(() => {
    if (!dispute) return
    gsap.from('.thread-entry', { x: -14, opacity: 0, stagger: 0.05, duration: 0.3, ease: 'power2.out' })
  }, [dispute])

  const threadEntries = useMemo(() => {
    if (!dispute) return []

    const initialEntry: DisputeResponseEntry = {
      id: `initial-${dispute.id}`,
      dispute_id: dispute.id,
      author_id: 'builder',
      author_role: 'builder',
      message: dispute.description,
      evidence_urls: dispute.evidence_urls || [],
      created_at: dispute.created_at,
      author: {
        full_name: 'Builder',
        role: 'builder',
      },
    }

    return [initialEntry, ...(dispute.responses || [])].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    )
  }, [dispute])

  const contractorHasResponded = useMemo(
    () => Boolean(dispute?.responses?.some((entry) => entry.author_role === 'contractor')),
    [dispute],
  )

  const canRespond = dispute && ['open', 'under_review', 'escalated'].includes(dispute.status)

  const awaitingBuilderReply = useMemo(() => {
    if (!dispute) return null
    if (!contractorHasResponded) return null
    if (!['open', 'under_review'].includes(dispute.status)) return null

    const elapsed = getHoursElapsed(dispute.created_at)
    const progress = Math.max(0, Math.min(100, (elapsed / 48) * 100))
    return { progress }
  }, [contractorHasResponded, dispute])

  const onUploadEvidence = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''

    if (!files.length || !user?.id) return

    const remaining = Math.max(0, 3 - evidence.length)
    if (!remaining) {
      toast.error('You can upload up to 3 files.')
      return
    }

    setUploading(true)

    try {
      const uploaded = await uploadEvidenceFiles(user.id, files.slice(0, remaining))
      setEvidence((prev) => [...prev, ...uploaded])
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? String(err.response?.data?.error || 'Failed to upload evidence')
        : err instanceof Error
          ? err.message
          : 'Failed to upload evidence'
      toast.error(message)
    } finally {
      setUploading(false)
    }
  }

  const submitResponse = async () => {
    if (!user?.id || !dispute) return
    if (message.trim().length < 20) {
      toast.error('Please write at least 20 characters.')
      return
    }

    setSubmitting(true)

    try {
      await axios.post(
        `${API_BASE}/disputes/${dispute.id}/respond`,
        {
          message: message.trim(),
          evidence_urls: evidence.map((item) => item.url),
        },
        { headers: authHeaders(user.id) },
      )

      setMessage('')
      setEvidence([])
      toast.success('Response submitted.')
      fetchDispute()
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? String(err.response?.data?.error || 'Failed to submit response')
        : 'Failed to submit response'
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-64 animate-pulse rounded bg-surface" />
        <div className="h-40 animate-pulse rounded-xl border border-border/70 bg-card" />
        <div className="h-80 animate-pulse rounded-xl border border-border/70 bg-card" />
      </div>
    )
  }

  if (error || !dispute) {
    return <div className="rounded-xl border border-red/30 bg-red/10 p-4 text-sm text-red"> {error || 'Dispute not found'}</div>
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center gap-2 text-xs text-muted">
        <Link href="/contractor" className="hover:text-text">Contractor</Link>
        <span>/</span>
        <Link href="/contractor/disputes" className="hover:text-text">Disputes</Link>
        <span>/</span>
        <span className="text-text">#{dispute.short_id}</span>
      </div>

      <section className="rounded-xl border border-border/70 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className={`inline-flex rounded-full border px-3 py-1 text-sm font-semibold ${getStatusBadgeClass(dispute.status)}`}>
              {dispute.status.replaceAll('_', ' ')}
            </span>
            <h1 className="mt-2 font-syne text-2xl font-bold text-text">Dispute #{dispute.short_id}</h1>
            <p className="mt-1 text-sm text-muted">{dispute.project_title}</p>
            <p className="mt-1 text-xs text-muted">Opened {formatDate(dispute.created_at)}</p>
          </div>

          {canRespond && (
            <button
              type="button"
              onClick={() => responseSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="rounded-lg border border-border/70 px-3 py-2 text-sm text-muted hover:text-text"
            >
              Add Response
            </button>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border/70 bg-card p-5">
        <h2 className="mb-3 font-syne text-lg font-bold text-text">Dispute Thread</h2>

        <div className="space-y-3">
          {threadEntries.map((entry) => {
            const isBuilder = entry.author_role === 'builder'
            const isContractor = entry.author_role === 'contractor'

            const entryClass = isBuilder
              ? 'border-primary bg-primary/5'
              : isContractor
                ? 'border-blue-500 bg-blue-500/5'
                : 'border-violet-500 bg-violet-500/10'

            const title = isBuilder
              ? ' Builder'
              : isContractor
                ? ' You (Contractor)'
                : ' DROITS Admin'

            return (
              <article key={entry.id} className={`thread-entry rounded-xl border-l-[3px] border border-border/70 p-4 ${entryClass}`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-text">{title}</p>
                  <p className="text-xs text-muted">{formatDate(entry.created_at)}</p>
                </div>

                <p className="text-sm text-text/95 whitespace-pre-wrap">{entry.message}</p>

                {!!entry.evidence_urls?.length && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {entry.evidence_urls.map((url, idx) => (
                      <a
                        key={`${url}-${idx}`}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="group flex items-center justify-center rounded-lg border border-border/70 bg-surface p-2 text-xs text-muted hover:text-text"
                      >
                        {url.match(/\.(png|jpg|jpeg|webp|gif|heic|heif)/i) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={url} alt="Evidence" className="h-16 w-full rounded object-cover" />
                        ) : (
                          <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> Attachment</span>
                        )}
                      </a>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>

        {awaitingBuilderReply && (
          <div className="mt-4 rounded-xl border border-dashed border-border bg-surface p-4">
            <p className="text-sm font-semibold text-text">Response submitted. Awaiting admin review.</p>
            <p className="mt-1 text-sm text-muted">Your response has been recorded and shared with admin reviewers.</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-card">
              <div className="h-full bg-primary" style={{ width: `${awaitingBuilderReply.progress}%` }} />
            </div>
          </div>
        )}
      </section>

      {canRespond && (
        <section ref={responseSectionRef} className="rounded-xl border border-border/70 bg-card p-5">
          <h3 className="font-syne text-lg font-bold text-text flex items-center gap-2"><MessageSquare className="h-5 w-5 text-primary" /> Add Your Response</h3>
          <p className="mt-1 text-sm text-muted">Share your evidence and context for this dispute.</p>

          <textarea
            rows={4}
            value={message}
            onChange={(event) => setMessage(event.target.value.slice(0, 1000))}
            placeholder="Provide your response in clear, factual terms..."
            className="mt-3 w-full rounded-xl border border-border/70 bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary"
          />
          <p className="mt-1 text-right text-xs text-muted">{message.length}/1000</p>

          <label className="mt-3 flex cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-border bg-surface p-4 text-sm text-muted hover:border-primary/40">
            <UploadCloud className="mr-2 h-4 w-4" />
            {uploading ? 'Uploading...' : 'Upload evidence (up to 3 files)'}
            <input
              type="file"
              multiple
              accept="image/*,application/pdf"
              className="hidden"
              disabled={uploading || evidence.length >= 3}
              onChange={onUploadEvidence}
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
                    className="text-xs text-muted hover:text-text"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={submitResponse}
            disabled={submitting || uploading}
            className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-[#0B0F14] disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Submit Response'}
          </button>
        </section>
      )}

      {dispute.status === 'open' && (
        <div className="rounded-xl border border-red/25 bg-red/10 p-3 text-sm text-red">
          <AlertTriangle className="mr-1 inline h-4 w-4" /> Respond promptly with complete evidence to reduce escalation risk.
        </div>
      )}
    </div>
  )
}
