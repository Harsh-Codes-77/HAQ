'use client'

import { useState, useEffect, useRef } from 'react'
import axios from 'axios'
import { useUser } from '@clerk/nextjs'
import {
  User, Shield, CheckCircle2, XCircle, Loader2, Upload, Save,
  ToggleLeft, ToggleRight, AlertTriangle, File as FileIcon
} from 'lucide-react'
import toast from 'react-hot-toast'

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

const SPECIALIZATION_OPTIONS = [
  'Structural Work', 'Civil Work', 'Electrical', 'Plumbing', 'Finishing',
  'Interior Work', 'Tiles & Flooring', 'Painting', 'Carpentry', 'Steel Work',
  'Waterproofing', 'HVAC', 'Landscaping', 'Excavation & Earthwork',
]

const EXPERIENCE_LEVELS = [
  { value: 'junior', label: 'Junior (0–3 years)' },
  { value: 'mid', label: 'Mid-level (3–7 years)' },
  { value: 'senior', label: 'Senior (7–15 years)' },
  { value: 'expert', label: 'Expert (15+ years)' },
]

const KYC_DOCS = [
  { type: 'aadhaar', label: 'Aadhaar Card', desc: 'Upload front + back of your Aadhaar card', required: true },
  { type: 'pan', label: 'PAN Card', desc: 'Personal or company PAN card', required: false },
  { type: 'bocw', label: 'BOCW Certificate', desc: 'Building & Other Construction Workers registration', required: false },
  { type: 'insurance', label: 'Insurance Certificate', desc: 'Contractor liability insurance document', required: false },
]

type Tab = 'profile' | 'kyc'

type KycStatus = Record<string, { status: 'not_uploaded' | 'uploading' | 'pending' | 'verified' | 'rejected'; url?: string }>

export default function ContractorProfilePage() {
  const { user } = useUser()
  const [activeTab, setActiveTab] = useState<Tab>('profile')
  const [profileData, setProfileData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  // Profile form state
  const [fullName, setFullName] = useState('')
  const [bio, setBio] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [specializations, setSpecializations] = useState<string[]>([])
  const [experienceLevel, setExperienceLevel] = useState('')
  const [yearsExperience, setYearsExperience] = useState(0)
  const [availableForWork, setAvailableForWork] = useState(true)
  const [saving, setSaving] = useState(false)

  // KYC state
  const [gstNumber, setGstNumber] = useState('')
  const [savingGst, setSavingGst] = useState(false)
  const [gstSaved, setGstSaved] = useState(false)
  const [gstError, setGstError] = useState('')
  const [submittingKyc, setSubmittingKyc] = useState(false)
  const [kycStatus, setKycStatus] = useState<KycStatus>({
    aadhaar: { status: 'not_uploaded' },
    pan: { status: 'not_uploaded' },
    bocw: { status: 'not_uploaded' },
    insurance: { status: 'not_uploaded' },
  })

  // one hidden file input per doc type
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    if (!user?.id) return
    axios
      .get(`${API_BASE}/users/me`, { headers: authHeaders(user.id) })
      .then((res) => {
        const d = res.data
        const fallbackName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()
        setProfileData(d)
        setFullName(d.full_name || fallbackName)
        setBio(d.bio || '')
        setCity(d.city || '')
        setState(d.state || '')
        setSpecializations(d.specializations || [])
        setExperienceLevel(d.experience_level || '')
        setYearsExperience(d.years_experience || 0)
        setAvailableForWork(d.available_for_work !== false)
        setGstNumber(d.gst_number || '')
      })
      .catch(() => toast.error('Failed to load profile'))
      .finally(() => setLoading(false))

    // Load existing KYC docs
    axios
      .get(`${API_BASE}/contractor/kyc/documents`, { headers: authHeaders(user.id) })
      .then((res) => {
        const docs: any[] = res.data.documents || []
        const newStatus: KycStatus = {
          aadhaar: { status: 'not_uploaded' },
          pan: { status: 'not_uploaded' },
          bocw: { status: 'not_uploaded' },
          insurance: { status: 'not_uploaded' },
        }
        for (const doc of docs) {
          if (newStatus[doc.document_type] !== undefined) {
            newStatus[doc.document_type] = { status: doc.status, url: doc.file_url }
          }
        }
        setKycStatus(newStatus)
      })
      .catch(() => {}) // silently fail if endpoint not yet available
  }, [user?.firstName, user?.id, user?.lastName])

  const toggleSpec = (spec: string) => {
    setSpecializations((prev) =>
      prev.includes(spec) ? prev.filter((s) => s !== spec) : [...prev, spec]
    )
  }

  const handleSaveProfile = async () => {
    if (!user?.id) return
    if (!fullName.trim()) {
      toast.error('Please add your contractor name')
      return
    }
    setSaving(true)
    try {
      const res = await axios.put(
        `${API_BASE}/contractor/profile`,
        {
          full_name: fullName.trim(),
          bio,
          city,
          state,
          specializations,
          experience_level: experienceLevel,
          years_experience: yearsExperience,
          available_for_work: availableForWork,
        },
        { headers: authHeaders(user.id) }
      )
      toast.success('Profile updated!')
      setProfileData((prev: any) => ({ ...prev, profile_completion: res.data.profile_completion }))
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveGst = async () => {
    if (!user?.id || !gstNumber.trim()) return
    setGstError('')
    setSavingGst(true)
    try {
      await axios.put(`${API_BASE}/contractor/kyc/gst`, { gst_number: gstNumber.trim() }, { headers: authHeaders(user.id) })
      setGstSaved(true)
      toast.success('GST number saved!')
      setProfileData((prev: any) => ({ ...prev, gst_number: gstNumber.trim().toUpperCase() }))
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Failed to save GST number'
      setGstError(msg)
      toast.error(msg)
    } finally {
      setSavingGst(false)
    }
  }

  const handleDocumentUpload = async (docType: string, file: File) => {
    if (!user?.id) return

    // Update UI to uploading
    setKycStatus((prev) => ({ ...prev, [docType]: { status: 'uploading' } }))

    const formData = new FormData()
    formData.append('file', file)
    formData.append('document_type', docType)

    try {
      const res = await axios.post<{ success: boolean; url: string; status: string }>(
        `${API_BASE}/uploads/kyc-document`,
        formData,
        { headers: authHeaders(user.id) }
      )
      setKycStatus((prev) => ({ ...prev, [docType]: { status: 'pending', url: res.data.url } }))
      toast.success(`${KYC_DOCS.find((d) => d.type === docType)?.label} uploaded! Under review.`)
    } catch (err: any) {
      setKycStatus((prev) => ({ ...prev, [docType]: { status: 'not_uploaded' } }))
      toast.error(err?.response?.data?.error || 'Upload failed. Please try again.')
    }
  }

  const onFileChange = (docType: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    handleDocumentUpload(docType, file)
    e.target.value = '' // reset so re-selecting same file works
  }

  if (loading) {
    return (
      <div className="page-content flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  const profileCompletion = profileData?.profile_completion || 0
  const displayName =
    fullName.trim() ||
    profileData?.full_name ||
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    'Contractor'
  const displayInitial = displayName.charAt(0).toUpperCase()

  const kycStatusBadge = (status: KycStatus[string]['status']) => {
    switch (status) {
      case 'verified':
        return <span className="flex items-center gap-1 text-xs text-[#22C55E] font-semibold"><CheckCircle2 className="w-3.5 h-3.5" /> Verified</span>
      case 'pending':
        return <span className="flex items-center gap-1 text-xs text-amber-400 font-semibold"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Under Review</span>
      case 'rejected':
        return <span className="flex items-center gap-1 text-xs text-[#EF4444] font-semibold"><XCircle className="w-3.5 h-3.5" /> Rejected</span>
      default:
        return <XCircle className="w-4 h-4 text-muted flex-shrink-0" />
    }
  }

  return (
    <div className="page-content space-y-6">
      {/* Profile Completion Banner */}
      {profileCompletion < 100 && (
        <div className="rounded-2xl border border-border/70 bg-card p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-semibold text-text">Profile Completeness</p>
            <span className={`text-sm font-bold ${profileCompletion >= 70 ? 'text-[#22C55E]' : 'text-amber-400'}`}>
              {profileCompletion}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-border overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${profileCompletion >= 70 ? 'bg-[#22C55E]' : 'bg-amber-400'}`}
              style={{ width: `${profileCompletion}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            {profileCompletion < 70 ? 'Complete your profile to get more visibility from builders.' : 'Great job! Your profile looks strong.'}
          </p>
        </div>
      )}

      {/* Tab Bar */}
      <div className="border-b border-border/70">
        <div className="flex gap-0">
          {[
            { key: 'profile' as Tab, label: 'Public Profile', icon: User },
            { key: 'kyc' as Tab, label: 'KYC Documents', icon: Shield },
          ].map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.key ? 'text-text border-primary' : 'text-muted border-transparent hover:text-text/80'
                }`}
              >
                <Icon className="w-4 h-4" /> {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-6">
          <div className="space-y-5">
            {/* Basic Info */}
            <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
              <h3 className="font-semibold text-text">Basic Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs text-muted mb-1.5">Contractor Name</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Ravi Kumar"
                    className="w-full rounded-xl border border-border/70 bg-bg px-4 py-2.5 text-sm text-text placeholder:text-muted focus:outline-none focus:border-primary/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1.5">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Mumbai"
                    className="w-full rounded-xl border border-border/70 bg-bg px-4 py-2.5 text-sm text-text placeholder:text-muted focus:outline-none focus:border-primary/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1.5">State</label>
                  <input
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="e.g., Maharashtra"
                    className="w-full rounded-xl border border-border/70 bg-bg px-4 py-2.5 text-sm text-text placeholder:text-muted focus:outline-none focus:border-primary/50"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-muted mb-1.5">Professional Bio</label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe your experience, expertise, and what makes you a great contractor..."
                  rows={4}
                  className="w-full rounded-xl border border-border/70 bg-bg px-4 py-3 text-sm text-text placeholder:text-muted resize-none focus:outline-none focus:border-primary/50"
                />
              </div>
            </div>

            {/* Experience */}
            <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
              <h3 className="font-semibold text-text">Experience</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted mb-1.5">Experience Level</label>
                  <select
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                    className="w-full rounded-xl border border-border/70 bg-bg px-4 py-2.5 text-sm text-text focus:outline-none focus:border-primary/50"
                  >
                    <option value="">Select level</option>
                    {EXPERIENCE_LEVELS.map((l) => (
                      <option key={l.value} value={l.value}>{l.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1.5">Years of Experience</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={yearsExperience}
                    onChange={(e) => setYearsExperience(parseInt(e.target.value) || 0)}
                    className="w-full rounded-xl border border-border/70 bg-bg px-4 py-2.5 text-sm text-text placeholder:text-muted focus:outline-none focus:border-primary/50"
                  />
                </div>
              </div>
            </div>

            {/* Specializations */}
            <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-3">
              <h3 className="font-semibold text-text">Specializations</h3>
              <p className="text-xs text-muted">Select all areas you specialize in</p>
              <div className="flex flex-wrap gap-2">
                {SPECIALIZATION_OPTIONS.map((spec) => (
                  <button
                    key={spec}
                    onClick={() => toggleSpec(spec)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      specializations.includes(spec)
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : 'border-border text-muted hover:border-border/70 hover:text-text'
                    }`}
                  >
                    {spec}
                  </button>
                ))}
              </div>
            </div>

            {/* Availability */}
            <div className="rounded-2xl border border-border/70 bg-card p-5 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-text">Available for Work</h3>
                <p className="text-xs text-muted mt-0.5">
                  {availableForWork ? 'You are visible to builders searching for contractors' : 'You are hidden from builder searches'}
                </p>
              </div>
              <button onClick={() => setAvailableForWork(!availableForWork)} className="text-primary">
                {availableForWork
                  ? <ToggleRight className="w-8 h-8 text-primary" />
                  : <ToggleLeft className="w-8 h-8 text-muted" />
                }
              </button>
            </div>

            {/* Save Button */}
            <button
              onClick={handleSaveProfile}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 btn-primary py-3 text-sm font-semibold disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>

          {/* Profile Preview */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-border/70 bg-card p-5">
              <p className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">Profile Preview</p>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-lg font-bold text-primary">
                  {displayInitial || 'C'}
                </div>
                <div>
                  <p className="text-sm font-semibold text-text">{displayName}</p>
                  <p className="text-xs text-muted">{city || 'City'}, {state || 'State'}</p>
                </div>
              </div>
              {bio && <p className="text-xs text-muted line-clamp-3">{bio}</p>}
              {specializations.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {specializations.slice(0, 4).map((s) => (
                    <span key={s} className="rounded-lg bg-bg border border-border/70 px-2 py-0.5 text-[10px] text-muted">{s}</span>
                  ))}
                  {specializations.length > 4 && (
                    <span className="text-[10px] text-muted">+{specializations.length - 4} more</span>
                  )}
                </div>
              )}
              {availableForWork && (
                <div className="mt-3 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
                  <span className="text-xs text-[#22C55E] font-medium">Available for Work</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'kyc' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-muted">
                KYC documents are reviewed manually by the DROITS team. Once submitted, allow 2–3 business days for verification. Your documents are stored securely.
              </p>
            </div>
          </div>

          {/* GST Number */}
          <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-text">GST Registration</h3>
                <p className="text-xs text-muted mt-0.5">Required for projects over ₹20L</p>
              </div>
              {profileData?.gst_number && (
                <span className="flex items-center gap-1 text-xs text-amber-400 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Submitted
                </span>
              )}
            </div>
            <div className="flex gap-3">
              <input
                value={gstNumber}
                onChange={(e) => { setGstNumber(e.target.value.toUpperCase()); setGstError(''); setGstSaved(false) }}
                placeholder="27AAPFU0939F1ZV"
                maxLength={15}
                className={`flex-1 rounded-xl border bg-bg px-4 py-2.5 text-sm text-text font-mono placeholder:text-muted placeholder:font-sans focus:outline-none uppercase transition-colors ${
                  gstError ? 'border-[rgba(239,68,68,0.5)] focus:border-[rgb(239,68,68)]' :
                  gstSaved ? 'border-[rgba(34,197,94,0.5)]' : 'border-border focus:border-primary/50'
                }`}
              />
              <button
                onClick={handleSaveGst}
                disabled={savingGst || !gstNumber.trim()}
                className="btn-primary px-4 py-2.5 text-sm font-semibold disabled:opacity-50 flex items-center gap-2"
              >
                {savingGst ? <Loader2 className="w-4 h-4 animate-spin" /> : gstSaved ? <CheckCircle2 className="w-4 h-4" /> : null}
                {savingGst ? 'Saving...' : gstSaved ? 'Saved!' : 'Save'}
              </button>
            </div>
            {gstError && <p className="text-xs text-[#EF4444] mt-1">{gstError}</p>}
            <p className="text-xs text-muted">Format: 15 characters (e.g. 27AAPFU0939F1ZV)</p>
          </div>

          {/* KYC Documents */}
          {KYC_DOCS.map((doc) => {
            const status = kycStatus[doc.type] || { status: 'not_uploaded' }
            const isUploading = status.status === 'uploading'
            const isPending = status.status === 'pending'
            const isVerified = status.status === 'verified'
            const isRejected = status.status === 'rejected'
            const hasDoc = isPending || isVerified || isRejected

            return (
              <div key={doc.type} className={`rounded-2xl border bg-card p-5 transition-colors ${
                isVerified ? 'border-[rgba(34,197,94,0.35)]' :
                isRejected ? 'border-[rgba(239,68,68,0.3)]' :
                isPending ? 'border-amber-500/30' :
                'border-border'
              }`}>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <h3 className="font-semibold text-text">{doc.label}</h3>
                      {doc.required && <span className="text-[10px] text-red-400 font-medium">REQUIRED</span>}
                    </div>
                    <p className="text-xs text-muted">{doc.desc}</p>
                  </div>
                  {kycStatusBadge(status.status)}
                </div>

                {/* Uploaded file preview when already submitted */}
                {hasDoc && status.url && (
                  <div className="flex items-center gap-2 mb-3 rounded-xl border border-border/70 bg-bg px-3 py-2.5">
                    <FileIcon className="w-4 h-4 text-muted flex-shrink-0" />
                    <p className="text-xs text-muted flex-1 truncate">Document uploaded</p>
                    <a
                      href={status.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline flex-shrink-0"
                    >
                      View
                    </a>
                  </div>
                )}

                {/* Upload / Re-upload button */}
                {!isVerified && (
                  <>
                    <button
                      onClick={() => fileRefs.current[doc.type]?.click()}
                      disabled={isUploading}
                      className={`flex items-center gap-2 rounded-xl border border-dashed px-4 py-3 w-full text-sm transition-colors disabled:opacity-60 ${
                        hasDoc
                          ? 'border-amber-500/40 text-amber-400 hover:border-amber-500/70'
                          : 'border-border text-muted hover:border-primary/50 hover:text-text'
                      }`}
                    >
                      {isUploading ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /> Uploading...</>
                      ) : (
                        <><Upload className="w-4 h-4" /> {hasDoc ? 'Replace Document' : 'Upload Document'}</>
                      )}
                    </button>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      className="hidden"
                      ref={(el) => { fileRefs.current[doc.type] = el }}
                      onChange={onFileChange(doc.type)}
                    />
                  </>
                )}

                <p className="text-xs text-muted mt-2">PDF, JPG or PNG, max 10MB.</p>

                {isRejected && (
                  <p className="mt-1.5 text-xs text-[#EF4444]">Your document was rejected. Please upload a clearer version.</p>
                )}
              </div>
            )
          })}
          {/* Submit KYC for Review CTA */}
          <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
            <div>
              <h3 className="font-semibold text-text">Submit KYC for Review</h3>
              <p className="text-xs text-muted mt-1">
                Once you&apos;ve uploaded your documents, click below to notify the DROITS team for manual verification.
                You&apos;ll receive a confirmation once reviewed (2–3 business days).
              </p>
            </div>

            {/* Summary of what's been uploaded */}
            <div className="space-y-2">
              {KYC_DOCS.map((doc) => {
                const s = kycStatus[doc.type] || { status: 'not_uploaded' }
                return (
                  <div key={doc.type} className="flex items-center justify-between text-xs">
                    <span className="text-muted">{doc.label}{doc.required && <span className="text-red-400 ml-1">*</span>}</span>
                    {s.status === 'verified' && <span className="text-[#22C55E] font-semibold"> Verified</span>}
                    {s.status === 'pending' && <span className="text-amber-400 font-semibold">Under Review</span>}
                    {s.status === 'uploading' && <span className="text-primary font-semibold">Uploading…</span>}
                    {s.status === 'rejected' && <span className="text-[#EF4444] font-semibold">Rejected</span>}
                    {s.status === 'not_uploaded' && <span className="text-muted">Not uploaded</span>}
                  </div>
                )
              })}
              {(gstSaved || profileData?.gst_number) && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">GST Number</span>
                  <span className="text-amber-400 font-semibold">Submitted</span>
                </div>
              )}
            </div>

            <button
              onClick={async () => {
                setSubmittingKyc(true)
                await new Promise((r) => setTimeout(r, 800)) // simulate submit
                setSubmittingKyc(false)
                toast.success('KYC submission noted! Our team will review within 2–3 business days. ')
              }}
              disabled={submittingKyc || Object.values(kycStatus).every(s => s.status === 'not_uploaded')}
              className="flex w-full items-center justify-center gap-2 btn-primary py-3 text-sm font-semibold disabled:opacity-50"
            >
              {submittingKyc ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting…</> : ' Submit KYC for Review'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
