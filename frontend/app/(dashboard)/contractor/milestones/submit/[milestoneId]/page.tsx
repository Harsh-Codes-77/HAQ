'use client'

import { abbreviateAmount } from '@/lib/format'
import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'
import { Upload, X, CheckCircle2, ArrowLeft, Loader2, FileImage, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

type MilestoneDetail = {
  id: string
  title: string
  description?: string
  amount: number
  net_amount: number
  sequence_order: number
  deadline?: string
  status: string
  rejection_reason?: string
  project_title: string
  project_city: string
  builder_name: string
}

export default function SubmitMilestonePage() {
  const { milestoneId } = useParams() as { milestoneId: string }
  const router = useRouter()
  const { user } = useUser()

  const [milestone, setMilestone] = useState<MilestoneDetail | null>(null)
  const [loadingMilestone, setLoadingMilestone] = useState(true)
  const [milestoneError, setMilestoneError] = useState<string | null>(null)

  const [description, setDescription] = useState('')
  const [photos, setPhotos] = useState<{ url: string; name: string }[]>([])
  const [uploading, setUploading] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!user?.id || !milestoneId) return
    setLoadingMilestone(true)
    axios
      .get<MilestoneDetail>(`${API_BASE}/milestones/${milestoneId}/details`, { headers: authHeaders(user.id) })
      .then((res) => setMilestone(res.data))
      .catch((err) => setMilestoneError(err?.response?.data?.error || 'Failed to load milestone'))
      .finally(() => setLoadingMilestone(false))
  }, [user?.id, milestoneId])

  const uploadFile = async (file: File) => {
    if (!user?.id) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await axios.post<{ url: string }>(`${API_BASE}/uploads/single`, formData, {
        headers: { ...authHeaders(user.id), 'Content-Type': 'multipart/form-data' },
      })
      setPhotos((prev) => [...prev, { url: res.data.url, name: file.name }])
    } catch {
      toast.error('Failed to upload photo. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (photos.length + files.length > 6) {
      toast.error('Maximum 6 photos allowed')
      return
    }
    files.forEach(uploadFile)
    e.target.value = ''
  }

  const removePhoto = (url: string) => {
    setPhotos((prev) => prev.filter((p) => p.url !== url))
  }

  const handleSubmit = async () => {
    if (!user?.id || !milestoneId) return
    if (description.length < 50) {
      toast.error('Description must be at least 50 characters')
      return
    }
    if (photos.length === 0) {
      toast.error('At least one photo is required')
      return
    }
    if (!confirmed) {
      toast.error('Please confirm that the work is complete')
      return
    }

    setSubmitting(true)
    try {
      await axios.put(
        `${API_BASE}/milestones/${milestoneId}/submit`,
        {
          proof_description: description,
          proof_urls: photos.map((p) => p.url),
        },
        { headers: authHeaders(user.id) }
      )
      setSubmitted(true)
      toast.success('Milestone submitted successfully! ')
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to submit. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loadingMilestone) {
    return (
      <div className="page-content flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  if (milestoneError || !milestone) {
    return (
      <div className="page-content">
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-sm text-[#EF4444] flex items-center gap-3">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {milestoneError || 'Milestone not found'}
        </div>
        <Link href="/contractor/milestones" className="mt-4 inline-flex items-center gap-2 text-sm text-muted hover:text-text">
          <ArrowLeft className="w-4 h-4" /> Back to Milestones
        </Link>
      </div>
    )
  }

  if (submitted) {
    return (
      <div className="page-content">
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-full bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)] flex items-center justify-center mb-5">
            <CheckCircle2 className="w-8 h-8 text-[#22C55E]" />
          </div>
          <h2 className="font-syne text-2xl font-bold text-text">Milestone Submitted!</h2>
          <p className="mt-2 text-muted text-sm max-w-sm">
            Your proof has been submitted for <strong className="text-text">{milestone.title}</strong>. The builder will review and approve your work.
          </p>
          <div className="mt-6 flex gap-3">
            <Link href="/contractor/milestones" className="btn-primary px-4 py-2 text-sm">View All Milestones</Link>
            <Link href="/contractor" className="rounded-xl border border-border/70 px-4 py-2 text-sm font-medium text-muted hover:text-text">Go to Overview</Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page-content space-y-6">
      <div>
        <Link href="/contractor/milestones" className="inline-flex items-center gap-2 text-sm text-muted hover:text-text mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to Milestones
        </Link>
      </div>

      {/* Milestone Info Card */}
      <div className="rounded-2xl border border-border/70 bg-card p-5 flex flex-col md:flex-row gap-4 md:items-center md:justify-between">
        <div>
          <p className="text-xs text-muted uppercase tracking-wide mb-1">{milestone.project_title} · {milestone.project_city}</p>
          <h3 className="text-lg font-semibold text-text">{milestone.title}</h3>
          {milestone.description && <p className="text-sm text-muted mt-1 max-w-xl">{milestone.description}</p>}
        </div>
        <div className="flex gap-4 flex-shrink-0">
          <div className="text-right">
            <p className="text-xs text-muted">Gross Amount</p>
            <p className="font-syne text-xl font-bold text-text">{formatINR(milestone.amount)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted">You Receive</p>
            <p className="font-syne text-xl font-bold text-[#22C55E]">{formatINR(milestone.net_amount)}</p>
          </div>
        </div>
      </div>

      {/* Rejection reason */}
      {milestone.rejection_reason && (
        <div className="rounded-xl border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.06)] px-4 py-3">
          <p className="text-sm font-semibold text-[#EF4444] mb-1">Previous Rejection Reason</p>
          <p className="text-sm text-muted">{milestone.rejection_reason}</p>
          <p className="text-xs text-muted mt-2">Please address this feedback in your resubmission.</p>
        </div>
      )}

      {/* Proof Description */}
      <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
        <h4 className="font-semibold text-text">Work Description <span className="text-xs text-muted font-normal ml-1">(minimum 50 characters)</span></h4>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the work you've completed for this milestone in detail. Include materials used, methods applied, quality checks done, etc."
          rows={5}
          className="w-full rounded-xl border border-border/70 bg-bg px-4 py-3 text-sm text-text placeholder:text-muted resize-none focus:outline-none focus:border-primary/50 transition-colors"
        />
        <p className={`text-xs ${description.length < 50 ? 'text-muted' : 'text-[#22C55E]'}`}>
          {description.length}/50+ characters {description.length >= 50 && ''}
        </p>
      </div>

      {/* Photo Upload */}
      <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-text">Work Photos <span className="text-red-400">*</span></h4>
          <span className="text-xs text-muted">{photos.length}/6 photos</span>
        </div>

        {photos.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {photos.map((photo) => (
              <div key={photo.url} className="relative group rounded-xl overflow-hidden border border-border/70 aspect-video bg-card">
                <img src={photo.url} alt={photo.name} className="w-full h-full object-cover" />
                <button
                  onClick={() => removePhoto(photo.url)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3 text-white" />
                </button>
              </div>
            ))}
          </div>
        )}

        {photos.length < 6 && (
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex flex-col items-center justify-center w-full rounded-xl border-2 border-dashed border-border hover:border-primary/50 py-8 transition-colors group disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="w-6 h-6 animate-spin text-primary mb-2" />
            ) : (
              <FileImage className="w-6 h-6 text-muted mb-2 group-hover:text-primary transition-colors" />
            )}
            <p className="text-sm text-muted">{uploading ? 'Uploading...' : 'Click to upload photos'}</p>
            <p className="text-xs text-muted/60 mt-1">JPG, PNG, WebP up to 10MB each</p>
          </button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {/* Confirmation + Submit */}
      <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-primary"
          />
          <span className="text-sm text-muted leading-relaxed">
            I confirm that the work described above has been completed as per the project requirements and milestone description. I understand that false submissions may result in account suspension.
          </span>
        </label>

        <button
          onClick={handleSubmit}
          disabled={submitting || description.length < 50 || photos.length === 0 || !confirmed}
          className="flex w-full items-center justify-center gap-2 btn-primary py-3 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</>
          ) : (
            <><Upload className="w-4 h-4" /> Submit for Approval</>
          )}
        </button>

        <p className="text-center text-xs text-muted">
          The builder will receive a notification and review your submission within 72 hours.
        </p>
      </div>
    </div>
  )
}
