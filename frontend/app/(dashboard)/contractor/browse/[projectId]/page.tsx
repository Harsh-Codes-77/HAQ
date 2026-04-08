'use client'

import { abbreviateAmount } from '@/lib/format'
import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'
import { ArrowLeft, MapPin, IndianRupee, Calendar, CheckCircle2, Loader2, AlertCircle, Building2, Clock } from 'lucide-react'
import toast from 'react-hot-toast'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

export default function ProjectApplyPage() {
  const { projectId } = useParams() as { projectId: string }
  const router = useRouter()
  const { user } = useUser()

  const [project, setProject] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const [coverMessage, setCoverMessage] = useState('')
  const [canMeetDeadline, setCanMeetDeadline] = useState(true)
  const [acceptsRates, setAcceptsRates] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [applied, setApplied] = useState(false)

  useEffect(() => {
    if (!user?.id || !projectId) return
    setLoading(true)
    axios
      .get(`${API_BASE}/projects/public/${projectId}`, { headers: authHeaders(user.id) })
      .then((res) => {
        setProject(res.data)
        if (res.data.has_applied) setApplied(true)
      })
      .catch((err) => setFetchError(err?.response?.data?.error || 'Project not found'))
      .finally(() => setLoading(false))
  }, [user?.id, projectId])

  const handleApply = async () => {
    if (!user?.id || !projectId) return
    if (coverMessage.length < 100) {
      toast.error('Cover message must be at least 100 characters')
      return
    }
    setSubmitting(true)
    try {
      await axios.post(
        `${API_BASE}/projects/${projectId}/apply`,
        { cover_message: coverMessage, can_meet_deadline: canMeetDeadline, accepts_rates: acceptsRates },
        { headers: authHeaders(user.id) }
      )
      setApplied(true)
      toast.success('Application submitted! The builder will be notified. ')
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to submit. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="page-content flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  if (fetchError || !project) {
    return (
      <div className="page-content">
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-sm text-[#EF4444] flex items-center gap-3">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {fetchError || 'Project not found'}
        </div>
        <Link href="/contractor/browse" className="mt-4 inline-flex items-center gap-2 text-sm text-muted hover:text-text">
          <ArrowLeft className="w-4 h-4" /> Back to Browse
        </Link>
      </div>
    )
  }

  if (applied) {
    return (
      <div className="page-content">
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-full bg-[rgba(34,197,94,0.12)] border border-[rgba(34,197,94,0.3)] flex items-center justify-center mb-5">
            <CheckCircle2 className="w-8 h-8 text-[#22C55E]" />
          </div>
          <h2 className="font-syne text-2xl font-bold text-text">Application Submitted!</h2>
          <p className="mt-2 text-muted text-sm max-w-sm">
            Your application for <strong className="text-text">{project.title}</strong> has been submitted. The builder will review it shortly.
          </p>
          <div className="mt-6 flex gap-3">
            <Link href="/contractor/browse" className="btn-primary px-4 py-2 text-sm">Browse More Projects</Link>
            <Link href="/contractor" className="rounded-xl border border-border/70 px-4 py-2 text-sm font-medium text-muted hover:text-text">Dashboard</Link>
          </div>
        </div>
      </div>
    )
  }

  const milestones = Array.isArray(project.milestones) ? project.milestones : []

  return (
    <div className="page-content space-y-6">
      <Link href="/contractor/browse" className="inline-flex items-center gap-2 text-sm text-muted hover:text-text">
        <ArrowLeft className="w-4 h-4" /> Back to Browse
      </Link>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6">
        {/* Left: Application Form */}
        <div className="space-y-5">
          {/* Project Summary Header */}
          <div className="rounded-2xl border border-border/70 bg-card p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-muted capitalize mb-1">
                  <Building2 className="w-3 h-3 inline mr-1" />
                  {project.project_type?.replace('_', ' ')}
                </p>
                <h2 className="font-syne text-xl font-bold text-text">{project.title}</h2>
                <div className="flex items-center gap-3 mt-2 text-xs text-muted flex-wrap">
                  <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {project.city}, {project.state}</span>
                  <span className="flex items-center gap-1"><IndianRupee className="w-3 h-3" />{formatINR(project.total_amount)}</span>
                  {project.end_date && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      Due {new Date(project.end_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex-shrink-0 text-right">
                <p className="text-xs text-muted">Applicants</p>
                <p className="text-lg font-bold text-text">{project.applicant_count}</p>
              </div>
            </div>
            {project.description && (
              <p className="mt-3 text-sm text-muted leading-relaxed">{project.description}</p>
            )}
          </div>

          {/* Cover Message */}
          <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-text">Cover Message <span className="text-red-400">*</span></h3>
              <span className="text-xs text-muted">min 100 characters</span>
            </div>
            <textarea
              value={coverMessage}
              onChange={(e) => setCoverMessage(e.target.value)}
              placeholder="Introduce yourself and explain why you're the right fit for this project. Mention your relevant experience, previous similar projects, and how you plan to approach the work..."
              rows={6}
              className="w-full rounded-xl border border-border/70 bg-bg px-4 py-3 text-sm text-text placeholder:text-muted resize-none focus:outline-none focus:border-primary/50 transition-colors"
            />
            <p className={`text-xs ${coverMessage.length < 100 ? 'text-muted' : 'text-[#22C55E]'}`}>
              {coverMessage.length}/100+ characters {coverMessage.length >= 100 && ''}
            </p>
          </div>

          {/* Confirmations */}
          <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-3">
            <h3 className="font-semibold text-text">Confirm Details</h3>

            <label className="flex items-start gap-3 cursor-pointer py-2 border-b border-border/40">
              <input type="checkbox" checked={canMeetDeadline} onChange={(e) => setCanMeetDeadline(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary" />
              <div>
                <p className="text-sm text-text">I can meet the project deadline</p>
                {project.end_date && (
                  <p className="text-xs text-muted mt-0.5">
                    Deadline: {new Date(project.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                )}
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer py-2">
              <input type="checkbox" checked={acceptsRates} onChange={(e) => setAcceptsRates(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary" />
              <div>
                <p className="text-sm text-text">I accept the project milestones and payment structure</p>
                <p className="text-xs text-muted mt-0.5">Total contract value: {formatINR(project.total_amount)}</p>
              </div>
            </label>
          </div>

          {/* Submit Button */}
          <button
            onClick={handleApply}
            disabled={submitting || coverMessage.length < 100}
            className="flex w-full items-center justify-center gap-2 btn-primary py-3 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Submitting Application...</>
            ) : (
              'Submit Application →'
            )}
          </button>
        </div>

        {/* Right: Project Details Sidebar */}
        <div className="space-y-4">
          {/* Builder Info */}
          <div className="rounded-2xl border border-border/70 bg-card p-5">
            <h4 className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">Builder Info</h4>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-sm font-bold text-primary">
                {project.builder_name?.[0]?.toUpperCase() || 'B'}
              </div>
              <div>
                <p className="text-sm font-semibold text-text">{project.builder_name}</p>
                <p className="text-xs text-muted">{project.builder_city}</p>
              </div>
            </div>
            <div className="mt-3 border-t border-border/70 pt-3">
              <p className="text-xs text-muted">{project.builder_projects_posted} project{project.builder_projects_posted !== 1 ? 's' : ''} posted on DROITS</p>
            </div>
          </div>

          {/* Requirements */}
          {project.requirements && (
            <div className="rounded-2xl border border-border/70 bg-card p-5">
              <h4 className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">Requirements</h4>
              <div className="space-y-2 text-xs">
                {project.requirements.gst_required && (
                  <div className="flex items-center gap-2 text-amber-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                    GST Registration Required
                  </div>
                )}
                {project.requirements.bocw_required && (
                  <div className="flex items-center gap-2 text-amber-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                    BOCW Certificate Required
                  </div>
                )}
                {project.requirements.insurance_required && (
                  <div className="flex items-center gap-2 text-amber-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                    Insurance Required
                  </div>
                )}
                {(project.requirements.specializations || []).length > 0 && (
                  <div>
                    <p className="text-muted mb-1">Specializations needed:</p>
                    <div className="flex flex-wrap gap-1">
                      {project.requirements.specializations.map((s: string) => (
                        <span key={s} className="rounded-lg bg-card border border-border/70 px-2 py-0.5 text-[10px] text-text">{s}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Milestones Preview */}
          {milestones.length > 0 && (
            <div className="rounded-2xl border border-border/70 bg-card p-5">
              <h4 className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">{milestones.length} Milestones</h4>
              <div className="space-y-2">
                {milestones.slice(0, 5).map((m: any, i: number) => (
                  <div key={m.id} className="flex items-center justify-between text-xs">
                    <span className="text-muted">{i + 1}. {m.title}</span>
                    <span className="text-text font-medium">{formatINR(m.amount)}</span>
                  </div>
                ))}
                {milestones.length > 5 && (
                  <p className="text-xs text-muted">+{milestones.length - 5} more milestones</p>
                )}
              </div>
            </div>
          )}

          {/* Note to Contractors */}
          {project.note_to_contractors && (
            <div className="rounded-2xl border border-border/70 bg-card p-5">
              <h4 className="text-xs uppercase tracking-wide text-muted font-semibold mb-2">Note from Builder</h4>
              <p className="text-xs text-muted italic">&ldquo;{project.note_to_contractors}&rdquo;</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
