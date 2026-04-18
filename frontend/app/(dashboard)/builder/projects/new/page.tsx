'use client'

import { abbreviateAmount } from '@/lib/format'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Check, ChevronLeft, ChevronRight, Info, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { gsap } from '@/lib/gsap'
import LongText from '@/components/ui/LongText'

type ProjectType = 'residential' | 'commercial' | 'industrial' | 'renovation'
type VisibilityType = 'public' | 'private'

type MilestoneForm = {
  id: string
  title: string
  amount: number
  deadline: string
  description: string
  sequence_order: number
}

type ProjectFormData = {
  title: string
  description: string
  project_type: ProjectType | ''
  city: string
  state: string
  pincode: string
  site_address: string
  start_date: string
  end_date: string
  total_amount: number
  special_requirements: string
  milestones: MilestoneForm[]
  specializations: string[]
  min_rating: 'any' | '3+' | '4+' | '4.5+'
  min_projects: 'any' | '5+' | '10+' | '20+'
  gst_required: boolean
  bocw_required: boolean
  insurance_required: boolean
  note_to_contractors: string
  visibility: VisibilityType
  bidding_enabled: boolean
  bid_deadline_days: number | null
  minimum_bid_amount: number | null
}

const STORAGE_KEY = 'haq_new_project_form'
const PROJECTS_REFRESH_KEY = 'haq_builder_projects_force_refresh'
const SITE_ADDRESS_MAX_LENGTH = 500
const MILESTONE_DESCRIPTION_MAX_LENGTH = 300

type NewProjectDraftStorage = {
  formData: Partial<ProjectFormData>
  currentStep?: number
  termsAccepted?: boolean
}

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (clerkId?: string | null) => (clerkId ? { Authorization: `Bearer ${clerkId}` } : {})

const STEP_LABELS = ['Project Details', 'Milestones', 'Requirements', 'Review & Post'] as const

const SPECIALIZATIONS = [
  'Civil Engineering',
  'Plumbing',
  'Electrical Work',
  'Masonry & Brickwork',
  'Carpentry & Woodwork',
  'Interior Design',
  'Structural Engineering',
  'MEP Engineering',
  'Painting & Finishing',
  'Waterproofing',
  'Tiling & Flooring',
  'HVAC',
  'Steel Fabrication',
  'Landscaping',
] as const

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Delhi',
  'Jammu & Kashmir',
  'Ladakh',
  'Chandigarh',
  'Puducherry',
  'Dadra & Nagar Haveli',
  'Daman & Diu',
  'Lakshadweep',
  'Andaman & Nicobar',
] as const

const projectTypeOptions: Array<{ value: ProjectType; label: string; icon: string }> = [
  { value: 'residential', label: 'Residential', icon: '' },
  { value: 'commercial', label: 'Commercial', icon: '' },
  { value: 'industrial', label: 'Industrial', icon: '' },
  { value: 'renovation', label: 'Renovation', icon: '' },
]

const createMilestone = (sequence: number): MilestoneForm => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  title: '',
  amount: 0,
  deadline: '',
  description: '',
  sequence_order: sequence,
})

const initialFormData: ProjectFormData = {
  title: '',
  description: '',
  project_type: '',
  city: '',
  state: '',
  pincode: '',
  site_address: '',
  start_date: '',
  end_date: '',
  total_amount: 0,
  special_requirements: '',
  milestones: [createMilestone(1)],
  specializations: [],
  min_rating: 'any',
  min_projects: 'any',
  gst_required: false,
  bocw_required: false,
  insurance_required: false,
  note_to_contractors: '',
  visibility: 'public',
  bidding_enabled: true,
  bid_deadline_days: 7,
  minimum_bid_amount: null,
}

const templates = {
  residential: [
    { title: 'Foundation Complete', percent: 20, description: 'Excavation, PCC, RCC foundation as per structural drawings' },
    { title: 'Plumbing & Drainage Rough-In', percent: 16, description: 'Underground plumbing, drainage pipes, and inspection' },
    { title: 'Electrical First Fix', percent: 20, description: 'Conduit laying, wiring, switch box installation' },
    { title: 'Masonry & Plastering', percent: 24, description: 'Brick/block work, internal and external plastering' },
    { title: 'Final Finishing & Handover', percent: 20, description: 'Flooring, painting, fixtures, final site cleaning' },
  ],
  commercial: [
    { title: 'Foundation & Structural Work', percent: 25, description: 'Piling, foundation, RCC columns and beams' },
    { title: 'MEP Rough-In', percent: 15, description: 'Mechanical, electrical, plumbing rough-in' },
    { title: 'Interior Civil Work', percent: 20, description: 'Partition walls, flooring base, false ceiling framing' },
    { title: 'Facade & Exterior', percent: 15, description: 'External cladding, glazing, waterproofing' },
    { title: 'Fit-Out & Finishing', percent: 15, description: 'Interior finishing, painting, fixtures' },
    { title: 'Testing & Handover', percent: 10, description: 'MEP testing, punch list, final handover' },
  ],
  renovation: [
    { title: 'Demolition & Site Preparation', percent: 20, description: 'Removal of existing work, debris disposal, site protection' },
    { title: 'Civil & Structural Repair', percent: 35, description: 'Structural repairs, new civil work as per drawings' },
    { title: 'Electrical & Plumbing Rework', percent: 25, description: 'New electrical wiring, plumbing replacement/addition' },
    { title: 'Finishing & Handover', percent: 20, description: 'Plastering, painting, flooring, handover' },
  ],
}

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))
const todayISO = () => new Date().toISOString().slice(0, 10)

const toDateLabel = (value?: string) => {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(d)
}

const addDays = (dateStr: string, days: number) => {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

const getBidDeadlineLabel = (days: number | null) => {
  if (!days) return 'No deadline'
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + days)
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

const dayDiff = (start: string, end: string) => {
  if (!start || !end) return 0
  const s = new Date(start)
  const e = new Date(end)
  s.setHours(0, 0, 0, 0)
  e.setHours(0, 0, 0, 0)
  return Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24))
}

const normalizeLoadedData = (loaded: Partial<ProjectFormData>): ProjectFormData => {
  const merged: ProjectFormData = {
    ...initialFormData,
    ...loaded,
    milestones: Array.isArray(loaded.milestones) && loaded.milestones.length > 0
      ? loaded.milestones.map((m, idx) => ({
          id: m.id || `${Date.now()}-${idx}-${Math.random().toString(36).slice(2)}`,
          title: m.title || '',
          amount: Number(m.amount || 0),
          deadline: m.deadline || '',
          description: m.description || '',
          sequence_order: Number(m.sequence_order || idx + 1),
        }))
      : [createMilestone(1)],
  }

  if (merged.milestones.length < 1) {
    merged.milestones = [createMilestone(1)]
  }

  return merged
}

export default function CreateProjectPage() {
  const router = useRouter()
  const { user } = useUser()

  const [currentStep, setCurrentStep] = useState(1)
  const [formData, setFormData] = useState<ProjectFormData>(initialFormData)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [termsError, setTermsError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const milestoneRefs = useRef<Record<string, HTMLDivElement | null>>({})

  const allocated = useMemo(
    () => formData.milestones.reduce((sum, milestone) => sum + Number(milestone.amount || 0), 0),
    [formData.milestones],
  )

  const remaining = useMemo(() => Number(formData.total_amount || 0) - allocated, [allocated, formData.total_amount])

  const hasAnyValue = useMemo(() => {
    const hasMain = [
      formData.title,
      formData.description,
      formData.project_type,
      formData.city,
      formData.state,
      formData.pincode,
      formData.site_address,
      formData.start_date,
      formData.end_date,
      formData.special_requirements,
      formData.note_to_contractors,
    ].some((v) => String(v || '').trim().length > 0)

    const hasMilestones = formData.milestones.some(
      (m) => m.title.trim() || Number(m.amount) > 0 || m.deadline || m.description.trim(),
    )

    return hasMain || Number(formData.total_amount) > 0 || hasMilestones || formData.specializations.length > 0
  }, [formData])

  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    if (!saved) return

    try {
      const parsed = JSON.parse(saved) as Partial<ProjectFormData> | NewProjectDraftStorage

      if (parsed && typeof parsed === 'object' && 'formData' in parsed) {
        const draft = parsed as NewProjectDraftStorage
        setFormData(normalizeLoadedData(draft.formData || {}))
        if (typeof draft.currentStep === 'number') {
          setCurrentStep(Math.min(4, Math.max(1, Math.floor(draft.currentStep))))
        }
        if (typeof draft.termsAccepted === 'boolean') {
          setTermsAccepted(draft.termsAccepted)
        }
      } else {
        // Backward compatibility with old format where only formData was saved
        setFormData(normalizeLoadedData(parsed as Partial<ProjectFormData>))
      }
    } catch {
      sessionStorage.removeItem(STORAGE_KEY)
    }
  }, [])

  useEffect(() => {
    const draft: NewProjectDraftStorage = {
      formData,
      currentStep,
      termsAccepted,
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  }, [formData, currentStep, termsAccepted])

  useEffect(() => {
    if (formData.minimum_bid_amount === null) return

    const maxAllowed = Number(formData.total_amount || 0)
    if (!Number.isFinite(maxAllowed) || maxAllowed < 0) return

    if (formData.minimum_bid_amount > maxAllowed) {
      setFormData((prev) => ({ ...prev, minimum_bid_amount: maxAllowed }))
      return
    }

    if (formData.minimum_bid_amount < 0) {
      setFormData((prev) => ({ ...prev, minimum_bid_amount: 0 }))
    }
  }, [formData.minimum_bid_amount, formData.total_amount])

  const setField = <K extends keyof ProjectFormData>(key: K, value: ProjectFormData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => {
      if (!prev[key as string]) return prev
      const next = { ...prev }
      delete next[key as string]
      return next
    })
  }

  const setMilestoneField = (index: number, key: keyof MilestoneForm, value: string | number) => {
    setFormData((prev) => {
      const next = [...prev.milestones]
      next[index] = { ...next[index], [key]: value }
      return {
        ...prev,
        milestones: next.map((m, idx) => ({ ...m, sequence_order: idx + 1 })),
      }
    })

    const fieldKey = `milestones.${index}.${key}`
    setErrors((prev) => {
      if (!prev[fieldKey]) return prev
      const next = { ...prev }
      delete next[fieldKey]
      return next
    })
  }

  const animateForward = () => {
    gsap.to('.step-content', {
      x: -40,
      opacity: 0,
      duration: 0.2,
      onComplete: () => {
        setCurrentStep((s) => Math.min(4, s + 1))
        requestAnimationFrame(() => {
          gsap.fromTo('.step-content', { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.25 })
        })
      },
    })
  }

  const animateBackward = () => {
    gsap.to('.step-content', {
      x: 40,
      opacity: 0,
      duration: 0.2,
      onComplete: () => {
        setCurrentStep((s) => Math.max(1, s - 1))
        requestAnimationFrame(() => {
          gsap.fromTo('.step-content', { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.25 })
        })
      },
    })
  }

  const animateToStep = (targetStep: number) => {
    if (targetStep === currentStep) return

    const isForward = targetStep > currentStep
    gsap.to('.step-content', {
      x: isForward ? -40 : 40,
      opacity: 0,
      duration: 0.2,
      onComplete: () => {
        setCurrentStep(targetStep)
        requestAnimationFrame(() => {
          gsap.fromTo(
            '.step-content',
            { x: isForward ? 40 : -40, opacity: 0 },
            { x: 0, opacity: 1, duration: 0.25 },
          )
        })
      },
    })
  }

  const focusFirstError = (newErrors: Record<string, string>) => {
    const firstKey = Object.keys(newErrors)[0]
    if (!firstKey) return

    const field = document.querySelector(`[data-field="${firstKey}"]`) as HTMLElement | null
    if (field) {
      field.scrollIntoView({ behavior: 'smooth', block: 'center' })
      if ('focus' in field && typeof field.focus === 'function') field.focus()
    }
  }

  const validateStep1 = () => {
    const nextErrors: Record<string, string> = {}
    const today = todayISO()

    if (formData.title.trim().length < 5) nextErrors.title = 'Title must be at least 5 characters'
    if (!formData.project_type) nextErrors.project_type = 'Please select a project type'
    if (formData.description.trim().length < 50) nextErrors.description = 'Description must be at least 50 characters'
    if (!formData.city.trim()) nextErrors.city = 'City is required'
    if (!formData.state.trim()) nextErrors.state = 'State is required'
    if (!formData.start_date) nextErrors.start_date = 'Start date is required'
    if (!formData.end_date) nextErrors.end_date = 'End date is required'

    if (formData.start_date && formData.start_date < today) {
      nextErrors.start_date = 'Start date must be today or a future date'
    }

    if (formData.start_date && formData.end_date) {
      const diff = dayDiff(formData.start_date, formData.end_date)
      if (diff < 7) nextErrors.end_date = 'End date must be at least 7 days after start date'
    }

    if (!Number(formData.total_amount)) {
      nextErrors.total_amount = 'Total budget is required'
    } else if (Number(formData.total_amount) < 100000 || Number(formData.total_amount) > 100000000) {
      nextErrors.total_amount = 'Budget must be between ₹1,00,000 and ₹10,00,00,000'
    }

    if (formData.bidding_enabled && formData.bid_deadline_days !== null) {
      if (!Number.isInteger(formData.bid_deadline_days) || formData.bid_deadline_days < 1 || formData.bid_deadline_days > 90) {
        nextErrors.bid_deadline_days = 'Bidding deadline must be between 1 and 90 days'
      }
    }

    if (formData.bidding_enabled && formData.minimum_bid_amount !== null) {
      const minimumBid = Number(formData.minimum_bid_amount)
      const totalBudget = Number(formData.total_amount || 0)

      if (!Number.isFinite(minimumBid) || minimumBid < 0) {
        nextErrors.minimum_bid_amount = 'Minimum bid must be zero or higher'
      } else if (minimumBid > totalBudget) {
        nextErrors.minimum_bid_amount = 'Minimum bid cannot be greater than total budget'
      }
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors)
      gsap.fromTo(
        '.next-btn',
        { x: -6 },
        {
          x: 6,
          duration: 0.06,
          yoyo: true,
          repeat: 5,
          onComplete: () => {
            gsap.set('.next-btn', { x: 0 })
          },
        },
      )
      return false
    }

    return true
  }

  const validateStep2 = () => {
    const nextErrors: Record<string, string> = {}

    if (formData.milestones.length < 1) {
      nextErrors.milestones = 'At least 1 milestone is required'
    }

    formData.milestones.forEach((milestone, index) => {
      if (!milestone.title.trim()) nextErrors[`milestones.${index}.title`] = 'Title is required'
      if (!(Number(milestone.amount) > 0)) nextErrors[`milestones.${index}.amount`] = 'Amount must be greater than 0'
      if (!milestone.deadline) nextErrors[`milestones.${index}.deadline`] = 'Deadline is required'

      if (milestone.deadline && formData.start_date && formData.end_date) {
        if (milestone.deadline < formData.start_date || milestone.deadline > formData.end_date) {
          nextErrors[`milestones.${index}.deadline`] = 'Deadline must be within project start and end dates'
        }
      }
    })

    if (Math.abs(remaining) > 1) {
      nextErrors.milestones_total = 'Milestone amounts must equal total project budget'
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors)
      return false
    }

    return true
  }

  const applyTemplate = (templateName: 'residential' | 'commercial' | 'renovation' | 'custom') => {
    const hasMilestoneValues = formData.milestones.some(
      (m) => m.title.trim() || Number(m.amount) > 0 || m.deadline || m.description.trim(),
    )

    if (hasMilestoneValues && !window.confirm('Replace existing milestones?')) {
      return
    }

    if (templateName === 'custom') {
      setFormData((prev) => ({ ...prev, milestones: [createMilestone(1)] }))
      return
    }

    const source = templates[templateName]
    const total = Number(formData.total_amount || 0)
    let running = 0
    const next = source.map((item, index) => {
      const isLast = index === source.length - 1
      const amount = isLast ? total - running : Math.round((item.percent / 100) * total)
      running += amount
      return {
        ...createMilestone(index + 1),
        title: item.title,
        description: item.description,
        amount,
      }
    })

    setFormData((prev) => ({ ...prev, milestones: next }))
  }

  const addMilestone = () => {
    if (formData.milestones.length >= 10) return

    setFormData((prev) => ({
      ...prev,
      milestones: [...prev.milestones, createMilestone(prev.milestones.length + 1)],
    }))

    requestAnimationFrame(() => {
      gsap.from('.milestone-card:last-child', { height: 0, opacity: 0, duration: 0.3, ease: 'power2.out' })
    })
  }

  const removeMilestone = (id: string) => {
    if (formData.milestones.length <= 1) return
    const el = milestoneRefs.current[id]

    if (el) {
      gsap.to(el, {
        height: 0,
        opacity: 0,
        duration: 0.25,
        onComplete: () => {
          setFormData((prev) => ({
            ...prev,
            milestones: prev.milestones
              .filter((milestone) => milestone.id !== id)
              .map((milestone, index) => ({ ...milestone, sequence_order: index + 1 })),
          }))
        },
      })
      return
    }

    setFormData((prev) => ({
      ...prev,
      milestones: prev.milestones
        .filter((milestone) => milestone.id !== id)
        .map((milestone, index) => ({ ...milestone, sequence_order: index + 1 })),
    }))
  }

  const moveMilestone = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1
    if (target < 0 || target >= formData.milestones.length) return

    setFormData((prev) => {
      const next = [...prev.milestones]
      const [current] = next.splice(index, 1)
      next.splice(target, 0, current)
      return {
        ...prev,
        milestones: next.map((m, i) => ({ ...m, sequence_order: i + 1 })),
      }
    })
  }

  const handleCancel = () => {
    if (hasAnyValue) {
      const ok = window.confirm('You have unsaved changes. Are you sure you want to cancel?')
      if (!ok) return
    }

    sessionStorage.removeItem(STORAGE_KEY)
    router.push('/builder/projects')
  }

  const handleSubmit = async () => {
    if (!termsAccepted) {
      setTermsError('Please accept the terms to proceed')
      return
    }

    setTermsError('')
    setIsSubmitting(true)

    try {
      const effectiveVisibility: VisibilityType = formData.bidding_enabled ? 'public' : formData.visibility

      const payload = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        project_type: formData.project_type,
        city: formData.city.trim(),
        state: formData.state.trim(),
        pincode: formData.pincode.trim() || undefined,
        site_address: formData.site_address.trim() || undefined,
        start_date: formData.start_date,
        end_date: formData.end_date,
        total_amount: Number(formData.total_amount),
        special_requirements: formData.special_requirements.trim() || undefined,
        bidding_enabled: formData.bidding_enabled,
        bid_deadline_days: formData.bidding_enabled ? formData.bid_deadline_days : null,
        minimum_bid_amount: formData.bidding_enabled ? formData.minimum_bid_amount : null,
        requirements: {
          specializations: formData.specializations,
          min_rating: formData.min_rating,
          min_projects: formData.min_projects,
          gst_required: formData.gst_required,
          bocw_required: formData.bocw_required,
          insurance_required: formData.insurance_required,
          note_to_contractors: formData.note_to_contractors.trim() || undefined,
          visibility: effectiveVisibility,
        },
        milestones: formData.milestones.map((milestone, index) => ({
          title: milestone.title.trim(),
          amount: Number(milestone.amount),
          deadline: milestone.deadline,
          description: milestone.description.trim() || undefined,
          sequence_order: index + 1,
        })),
      }

      const res = await axios.post<{ project_id: string }>(`${API_BASE}/projects`, payload, {
        headers: authHeaders(user?.id),
      })

      sessionStorage.removeItem(STORAGE_KEY)
      sessionStorage.setItem(PROJECTS_REFRESH_KEY, '1')
      toast.success(' Project posted! Redirecting...', { duration: 4000, position: 'top-right' })

      setTimeout(() => {
        router.push(`/builder/projects/${res.data.project_id}`)
      }, 1500)
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? err.response?.data?.error || 'Failed to post project'
        : 'Failed to post project'
      toast.error(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const durationDays = dayDiff(formData.start_date, formData.end_date)
  const durationMonths = Math.floor(Math.max(durationDays, 0) / 30)
  const durationRemainDays = Math.max(durationDays, 0) % 30

  const suggestedMinimumBid = useMemo(
    () => Math.max(0, Math.min(Number(formData.total_amount || 0), Math.round(Number(formData.total_amount || 0) * 0.5))),
    [formData.total_amount],
  )

  const bidDeadlinePreview = useMemo(() => {
    if (!formData.bidding_enabled) return 'Manual invites only'
    return getBidDeadlineLabel(formData.bid_deadline_days)
  }, [formData.bid_deadline_days, formData.bidding_enabled])

  const progress = formData.total_amount > 0 ? (allocated / formData.total_amount) * 100 : 0
  const isPerfectBudget = Math.abs(remaining) <= 1

  return (
    <div className="w-full pb-16">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-syne text-3xl font-bold text-text">Post New Project</h1>
          <p className="mt-1 text-sm text-muted">Create your project in 4 simple steps.</p>
        </div>
      </div>

      <div className="sticky top-4 z-20 mb-6 rounded-xl border border-border/70 bg-surface p-4 backdrop-blur-md">
        <div className="grid grid-cols-4 items-start gap-2 sm:gap-4">
          {STEP_LABELS.map((label, index) => {
            const step = index + 1
            const isCompleted = step < currentStep
            const isCurrent = step === currentStep
            const isFuture = step > currentStep

            return (
              <div key={label} className="relative flex flex-col items-center">
                {step < 4 && (
                  <div className="absolute left-1/2 top-4 hidden h-[2px] w-full -translate-y-1/2 sm:block">
                    <div className="h-full w-full bg-border" />
                    {isCompleted && (
                      <div className="absolute inset-0 h-full bg-primary" />
                    )}
                  </div>
                )}

                <div
                  className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full border text-sm font-bold"
                  style={{
                    background: isCompleted ? 'var(--primary)' : isCurrent ? 'var(--surface)' : 'var(--card)',
                    borderColor: isCompleted || isCurrent ? 'var(--primary)' : 'var(--border)',
                    color: isCompleted ? 'white' : isCurrent ? 'var(--primary)' : 'var(--muted)',
                  }}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : step}
                </div>

                <span className={`mt-2 hidden text-xs sm:block ${isFuture ? 'text-muted' : 'text-text'}`}>
                  {label}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="step-content space-y-6">
        {currentStep === 1 && (
          <section className="rounded-xl border border-border/70 bg-card p-8">
            <div className="grid grid-cols-1 gap-6">
              <div>
                <label className="mb-2 block text-sm font-semibold text-text">Project Title *</label>
                <input
                  data-field="title"
                  value={formData.title}
                  onChange={(e) => setField('title', e.target.value.slice(0, 100))}
                  onBlur={() => {
                    if (formData.title.trim().length < 5) {
                      setErrors((prev) => ({ ...prev, title: 'Title must be at least 5 characters' }))
                    }
                  }}
                  placeholder="e.g. Sharma Residence Ground Floor"
                  className="w-full rounded-xl border bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                  style={{ borderColor: errors.title ? 'var(--red)' : 'var(--border)' }}
                />
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--red)' }}>{errors.title || ''}</span>
                  <span className="text-muted">{formData.title.length}/100</span>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">Project Type *</label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {projectTypeOptions.map((option) => {
                    const selected = formData.project_type === option.value
                    return (
                      <button
                        key={option.value}
                        data-field="project_type"
                        type="button"
                        onClick={() => setField('project_type', option.value)}
                        className="rounded-lg border p-4 text-left transition-all hover:border-primary/50"
                        style={{
                          borderWidth: selected ? 2 : 1,
                          borderColor: selected ? 'var(--primary)' : 'var(--border)',
                          background: selected ? 'color-mix(in oklab, var(--primary), transparent 92%)' : 'var(--card)',
                        }}
                      >
                        <div className="text-2xl">{option.icon}</div>
                        <div className="mt-2 text-sm font-semibold text-text">{option.label}</div>
                      </button>
                    )
                  })}
                </div>
                {errors.project_type && <p className="mt-2 text-xs" style={{ color: 'var(--red)' }}>{errors.project_type}</p>}
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">Description *</label>
                <textarea
                  data-field="description"
                  rows={5}
                  value={formData.description}
                  onChange={(e) => setField('description', e.target.value.slice(0, 2000))}
                  onBlur={() => {
                    if (formData.description.trim().length < 50) {
                      setErrors((prev) => ({ ...prev, description: 'Description must be at least 50 characters' }))
                    }
                  }}
                  placeholder="Describe the scope of work, materials to be used, quality standards expected..."
                  className="w-full rounded-xl border bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                  style={{ borderColor: errors.description ? 'var(--red)' : 'var(--border)' }}
                />
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--red)' }}>{errors.description || ''}</span>
                  <span className="text-muted">{formData.description.length}/2000</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">City *</label>
                  <input
                    data-field="city"
                    value={formData.city}
                    onChange={(e) => setField('city', e.target.value)}
                    placeholder="e.g. Pune"
                    className="w-full rounded-xl border bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                    style={{ borderColor: errors.city ? 'var(--red)' : 'var(--border)' }}
                  />
                  {errors.city && <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors.city}</p>}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">State *</label>
                  <select
                    data-field="state"
                    value={formData.state}
                    onChange={(e) => setField('state', e.target.value)}
                    className="w-full rounded-xl border bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                    style={{ borderColor: errors.state ? 'var(--red)' : 'var(--border)' }}
                  >
                    <option value="">Select state</option>
                    {INDIAN_STATES.map((state) => (
                      <option key={state} value={state}>{state}</option>
                    ))}
                  </select>
                  {errors.state && <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors.state}</p>}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">Pincode</label>
                  <input
                    value={formData.pincode}
                    onChange={(e) => setField('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit pincode"
                    className="w-full rounded-xl border border-border/70 bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">Site Address</label>
                  <textarea
                    rows={2}
                    value={formData.site_address}
                    onChange={(e) => setField('site_address', e.target.value.slice(0, SITE_ADDRESS_MAX_LENGTH))}
                    className="w-full rounded-xl border border-border/70 bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                  />
                  <p className="mt-1 text-right text-xs text-muted">{formData.site_address.length}/{SITE_ADDRESS_MAX_LENGTH}</p>
                </div>
              </div>

              <div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">Start Date *</label>
                    <input
                      data-field="start_date"
                      type="date"
                      min={todayISO()}
                      value={formData.start_date}
                      onChange={(e) => setField('start_date', e.target.value)}
                      className="w-full rounded-xl border bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                      style={{ borderColor: errors.start_date ? 'var(--red)' : 'var(--border)' }}
                    />
                    {errors.start_date && <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors.start_date}</p>}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">End Date *</label>
                    <input
                      data-field="end_date"
                      type="date"
                      min={formData.start_date ? addDays(formData.start_date, 7) : addDays(todayISO(), 7)}
                      value={formData.end_date}
                      onChange={(e) => setField('end_date', e.target.value)}
                      className="w-full rounded-xl border bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                      style={{ borderColor: errors.end_date ? 'var(--red)' : 'var(--border)' }}
                    />
                    {errors.end_date && <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors.end_date}</p>}
                  </div>
                </div>

                {!!(formData.start_date && formData.end_date && durationDays > 0) && (
                  <p className="mt-3 text-sm text-muted">
                    Project Duration: <span className="font-semibold text-text">{durationDays} days</span> ({durationMonths} months {durationRemainDays} days)
                    {durationDays < 30 && (
                      <span className="ml-2 font-medium" style={{ color: 'color-mix(in oklab, var(--red), var(--primary) 35%)' }}>
                        Very short timeline
                      </span>
                    )}
                    {durationDays > 730 && (
                      <span className="ml-2 font-medium" style={{ color: 'color-mix(in oklab, var(--red), var(--primary) 35%)' }}>
                        Very long timeline
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">Total Budget *</label>
                <div
                  className="flex items-center rounded-xl border bg-surface px-4"
                  style={{ borderColor: errors.total_amount ? 'var(--red)' : 'var(--border)' }}
                >
                  <span className="mr-2 text-sm font-semibold text-muted">₹</span>
                  <input
                    data-field="total_amount"
                    type="number"
                    min={100000}
                    max={100000000}
                    value={formData.total_amount || ''}
                    onChange={(e) => setField('total_amount', Number(e.target.value || 0))}
                    className="w-full bg-transparent py-3 text-sm text-text outline-none"
                  />
                </div>
                <p className="mt-1 text-xs text-muted">Minimum ₹1,00,000 — Maximum ₹10,00,00,000</p>
                <p className="mt-1 text-sm font-medium text-text">{formatINR(formData.total_amount || 0)}</p>
                {errors.total_amount && <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors.total_amount}</p>}
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">Special Requirements</label>
                <textarea
                  rows={3}
                  value={formData.special_requirements}
                  onChange={(e) => setField('special_requirements', e.target.value.slice(0, 500))}
                  placeholder="Any specific site conditions, working hours restrictions, material preferences..."
                  className="w-full rounded-xl border border-border/70 bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                />
                <p className="mt-1 text-right text-xs text-muted">{formData.special_requirements.length}/500</p>
              </div>

              <div className="rounded-xl border border-border/70 bg-surface p-5">
                <h3 className="text-base font-bold text-text">⚙️ Bidding Settings</h3>
                <p className="mt-1 text-sm text-muted">Control how contractors bid on your project.</p>

                <div className="mt-5 space-y-5">
                  <div className="rounded-xl border border-border/70 bg-card p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-text">Accept contractor bids</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextEnabled = !formData.bidding_enabled
                          setField('bidding_enabled', nextEnabled)
                          if (nextEnabled) {
                            setField('visibility', 'public')
                          }
                          if (!nextEnabled) {
                            setField('minimum_bid_amount', null)
                            setErrors((prev) => {
                              const next = { ...prev }
                              delete next.minimum_bid_amount
                              delete next.bid_deadline_days
                              return next
                            })
                          }
                        }}
                        className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                        style={{ background: formData.bidding_enabled ? 'var(--primary)' : 'var(--muted)' }}
                        aria-label="Accept contractor bids"
                      >
                        <span
                          className="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                          style={{ transform: `translateX(${formData.bidding_enabled ? '24px' : '4px'})` }}
                        />
                      </button>
                    </div>

                    {formData.bidding_enabled ? (
                      <p className="mt-2 text-xs text-muted">
                        Contractors will be notified and can submit competitive bids.
                        <br />
                        You review all bids and choose the best one.
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-muted">
                        You&apos;ll manually invite specific contractors.
                        <br />
                        No competitive bidding.
                      </p>
                    )}
                  </div>

                  {formData.bidding_enabled && (
                    <div className="rounded-xl border border-border/70 bg-card p-4">
                      <label className="mb-2 block text-sm font-semibold text-text">Close bidding after:</label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: '3 days', value: 3 },
                          { label: '7 days', value: 7 },
                          { label: '14 days', value: 14 },
                          { label: '30 days', value: 30 },
                          { label: 'No deadline', value: null },
                        ].map((option) => {
                          const isSelected = formData.bid_deadline_days === option.value
                          return (
                            <button
                              key={option.label}
                              type="button"
                              data-field="bid_deadline_days"
                              onClick={() => setField('bid_deadline_days', option.value)}
                              className="rounded-full px-3 py-1.5 text-xs font-semibold"
                              style={{
                                background: isSelected ? 'var(--primary)' : 'var(--card)',
                                border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
                                color: isSelected ? 'white' : 'var(--text)',
                              }}
                            >
                              {option.label}
                            </button>
                          )
                        })}
                      </div>
                      <p className="mt-2 text-xs text-muted">
                        After this period, no new bids accepted.
                        <br />
                        You can still accept existing bids anytime.
                      </p>
                      <p className="mt-2 text-sm font-semibold text-text">Bidding closes: {bidDeadlinePreview}</p>
                      {errors.bid_deadline_days && <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors.bid_deadline_days}</p>}
                    </div>
                  )}

                  {formData.bidding_enabled && (
                    <div className="rounded-xl border border-border/70 bg-card p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-text">Set minimum bid amount</p>
                        <button
                          type="button"
                          onClick={() => {
                            if (formData.minimum_bid_amount === null) {
                              setField('minimum_bid_amount', suggestedMinimumBid)
                              return
                            }
                            setField('minimum_bid_amount', null)
                            setErrors((prev) => {
                              if (!prev.minimum_bid_amount) return prev
                              const next = { ...prev }
                              delete next.minimum_bid_amount
                              return next
                            })
                          }}
                          className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                          style={{ background: formData.minimum_bid_amount !== null ? 'var(--primary)' : 'var(--muted)' }}
                          aria-label="Set minimum bid amount"
                        >
                          <span
                            className="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                            style={{ transform: `translateX(${formData.minimum_bid_amount !== null ? '24px' : '4px'})` }}
                          />
                        </button>
                      </div>

                      {formData.minimum_bid_amount !== null && (
                        <div className="mt-3">
                          <label className="mb-1 block text-sm font-medium text-text">Contractors must bid at least ₹{formatINR(formData.minimum_bid_amount || 0)}</label>
                          <div
                            className="flex items-center rounded-xl border bg-surface px-3"
                            style={{ borderColor: errors.minimum_bid_amount ? 'var(--red)' : 'var(--border)' }}
                          >
                            <span className="mr-2 text-sm text-muted">₹</span>
                            <input
                              data-field="minimum_bid_amount"
                              type="number"
                              min={0}
                              max={Math.max(0, Number(formData.total_amount || 0))}
                              value={formData.minimum_bid_amount}
                              onChange={(e) => {
                                const raw = Number(e.target.value || 0)
                                const upper = Math.max(0, Number(formData.total_amount || 0))
                                const clamped = Math.max(0, Math.min(raw, upper))
                                setField('minimum_bid_amount', clamped)
                              }}
                              className="w-full bg-transparent py-2.5 text-sm text-text outline-none"
                            />
                          </div>
                          <p className="mt-1 text-xs text-muted">Default suggestion: 50% of project budget ({formatINR(suggestedMinimumBid)})</p>
                          {errors.minimum_bid_amount && (
                            <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors.minimum_bid_amount}</p>
                          )}
                        </div>
                      )}

                      <p className="mt-2 text-xs text-muted">Prevents unrealistically low bids that compromise quality.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-8 flex items-center justify-between">
              <button
                type="button"
                onClick={handleCancel}
                className="rounded-xl border border-border/70 bg-surface px-5 py-3 text-sm font-semibold text-text hover:border-primary/40"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) animateForward()
                }}
                className="next-btn inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white hover:opacity-95"
              >
                Next: Define Milestones <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {currentStep === 2 && (
          <>
            <div className="sticky top-[92px] z-10 rounded-xl border border-border/70 bg-surface p-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <p className="text-xs text-muted">Total Budget</p>
                  <p className="text-lg font-bold text-text">{formatINR(formData.total_amount || 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">Allocated</p>
                  <p className="text-lg font-bold text-primary">{formatINR(allocated)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">Remaining</p>
                  {Math.abs(remaining) <= 1 ? (
                    <p className="text-lg font-bold text-primary">{formatINR(0)}  Perfect</p>
                  ) : remaining > 0 ? (
                    <p className="text-lg font-bold" style={{ color: 'color-mix(in oklab, var(--red), var(--primary) 35%)' }}>
                      {formatINR(remaining)} unallocated
                    </p>
                  ) : (
                    <p className="text-lg font-bold" style={{ color: 'var(--red)' }}>
                      {formatINR(Math.abs(remaining))} over budget!
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-card">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.max(0, Math.min(progress, 100))}%`,
                    background:
                      Math.abs(remaining) <= 1
                        ? 'var(--primary)'
                        : remaining > 0
                          ? 'color-mix(in oklab, var(--red), var(--primary) 35%)'
                          : 'var(--red)',
                  }}
                />
              </div>
            </div>

            <section className="rounded-xl border border-border/70 bg-card p-8">
              <div className="mb-6 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-text">Quick Start:</span>
                <button
                  type="button"
                  onClick={() => applyTemplate('residential')}
                  className="rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold text-text hover:border-primary/50"
                >
                   Residential (5 milestones)
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate('commercial')}
                  className="rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold text-text hover:border-primary/50"
                >
                   Commercial (6 milestones)
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate('renovation')}
                  className="rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold text-text hover:border-primary/50"
                >
                   Renovation (4 milestones)
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate('custom')}
                  className="rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold text-text hover:border-primary/50"
                >
                  + Custom (start blank)
                </button>
              </div>

              <div className="space-y-4">
                {formData.milestones.map((milestone, index) => {
                  const hasAny = milestone.title.trim() || Number(milestone.amount) > 0 || milestone.deadline
                  const complete = milestone.title.trim() && Number(milestone.amount) > 0 && milestone.deadline
                  const pct = formData.total_amount > 0 ? ((milestone.amount || 0) / formData.total_amount) * 100 : 0

                  return (
                    <div
                      key={milestone.id}
                      ref={(el) => {
                        milestoneRefs.current[milestone.id] = el
                      }}
                      className="milestone-card overflow-hidden rounded-xl border border-border/70 bg-card p-5"
                    >
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <span className="text-lg text-muted">⠿</span>
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              background: complete
                                ? 'var(--primary)'
                                : hasAny
                                  ? 'color-mix(in oklab, var(--red), var(--primary) 35%)'
                                  : 'var(--muted)',
                            }}
                          />
                          <p className="text-sm font-bold text-text">Milestone {index + 1}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => moveMilestone(index, 'up')}
                            disabled={index === 0}
                            className="rounded-md border border-border/70 px-2 py-1 text-xs text-muted disabled:opacity-40"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => moveMilestone(index, 'down')}
                            disabled={index === formData.milestones.length - 1}
                            className="rounded-md border border-border/70 px-2 py-1 text-xs text-muted disabled:opacity-40"
                          >
                            ↓
                          </button>
                          {formData.milestones.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeMilestone(milestone.id)}
                              className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs"
                              style={{ borderColor: 'color-mix(in oklab, var(--red), transparent 50%)', color: 'var(--red)' }}
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-muted">Title *</label>
                          <input
                            data-field={`milestones.${index}.title`}
                            value={milestone.title}
                            onChange={(e) => setMilestoneField(index, 'title', e.target.value.slice(0, 80))}
                            placeholder="e.g. Foundation Complete"
                            className="w-full rounded-xl border bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
                            style={{ borderColor: errors[`milestones.${index}.title`] ? 'var(--red)' : 'var(--border)' }}
                          />
                          {errors[`milestones.${index}.title`] && (
                            <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors[`milestones.${index}.title`]}</p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-muted">Amount *</label>
                          <div
                            className="flex items-center rounded-xl border bg-surface px-3"
                            style={{ borderColor: errors[`milestones.${index}.amount`] ? 'var(--red)' : 'var(--border)' }}
                          >
                            <span className="mr-2 text-sm text-muted">₹</span>
                            <input
                              data-field={`milestones.${index}.amount`}
                              type="number"
                              min={0}
                              value={milestone.amount || ''}
                              onChange={(e) => setMilestoneField(index, 'amount', Number(e.target.value || 0))}
                              className="w-full bg-transparent py-2.5 text-sm text-text outline-none"
                            />
                          </div>
                          <p className="mt-1 text-xs text-muted">{pct.toFixed(2)}% of total budget</p>
                          {errors[`milestones.${index}.amount`] && (
                            <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors[`milestones.${index}.amount`]}</p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-muted">Deadline *</label>
                          <input
                            data-field={`milestones.${index}.deadline`}
                            type="date"
                            min={formData.start_date || undefined}
                            max={formData.end_date || undefined}
                            value={milestone.deadline}
                            onChange={(e) => setMilestoneField(index, 'deadline', e.target.value)}
                            className="w-full rounded-xl border bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
                            style={{ borderColor: errors[`milestones.${index}.deadline`] ? 'var(--red)' : 'var(--border)' }}
                          />
                          {errors[`milestones.${index}.deadline`] && (
                            <p className="mt-1 text-xs" style={{ color: 'var(--red)' }}>{errors[`milestones.${index}.deadline`]}</p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-muted">Description</label>
                          <input
                            value={milestone.description}
                            onChange={(e) => setMilestoneField(index, 'description', e.target.value.slice(0, MILESTONE_DESCRIPTION_MAX_LENGTH))}
                            placeholder="Brief description of deliverables"
                            className="w-full rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
                          />
                          <p className="mt-1 text-right text-xs text-muted">{milestone.description.length}/{MILESTONE_DESCRIPTION_MAX_LENGTH}</p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {errors.milestones && <p className="mt-3 text-xs" style={{ color: 'var(--red)' }}>{errors.milestones}</p>}
              {errors.milestones_total && <p className="mt-2 text-xs" style={{ color: 'var(--red)' }}>{errors.milestones_total}</p>}

              <button
                type="button"
                onClick={addMilestone}
                disabled={formData.milestones.length >= 10}
                className="mt-5 inline-flex items-center gap-2 rounded-xl border border-primary px-4 py-2 text-sm font-semibold text-primary disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> Add Another Milestone
              </button>

              <div className="mt-8 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={animateBackward}
                  className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-surface px-5 py-3 text-sm font-semibold text-text hover:border-primary/40"
                >
                  <ChevronLeft className="h-4 w-4" /> Back
                </button>

                <button
                  type="button"
                  title={isPerfectBudget ? '' : 'Allocate full budget across milestones to proceed'}
                  disabled={!isPerfectBudget}
                  onClick={() => {
                    if (!validateStep2()) return
                    animateForward()
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Next: Add Requirements <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </section>
          </>
        )}

        {currentStep === 3 && (
          <section className="rounded-xl border border-border/70 bg-card p-8">
            <div className="space-y-8">
              <div>
                <h3 className="text-base font-bold text-text">Specializations Needed</h3>
                <p className="mt-1 text-sm text-muted">What skills does your contractor need?</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SPECIALIZATIONS.map((specialization) => {
                    const selected = formData.specializations.includes(specialization)
                    return (
                      <button
                        key={specialization}
                        type="button"
                        onClick={() => {
                          setField(
                            'specializations',
                            selected
                              ? formData.specializations.filter((item) => item !== specialization)
                              : [...formData.specializations, specialization],
                          )
                        }}
                        className="rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-primary/50"
                        style={{
                          borderColor: selected ? 'var(--primary)' : 'var(--border)',
                          background: selected ? 'color-mix(in oklab, var(--primary), transparent 88%)' : 'var(--card)',
                          color: selected ? 'var(--primary)' : 'var(--muted)',
                        }}
                      >
                        {specialization}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-base font-bold text-text">Minimum Contractor Requirements</h3>
                <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border border-border/70 bg-surface p-4">
                    <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-text">
                      Minimum Rating
                      <span title="Contractors below this rating won't see your project" className="text-muted"><Info className="h-3.5 w-3.5" /></span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {['any', '3+', '4+', '4.5+'].map((rating) => {
                        const selected = formData.min_rating === rating
                        return (
                          <button
                            key={rating}
                            type="button"
                            onClick={() => setField('min_rating', rating as ProjectFormData['min_rating'])}
                            className="rounded-full px-3 py-1.5 text-xs font-semibold"
                            style={{
                              background: selected ? 'var(--primary)' : 'var(--card)',
                              border: `1px solid ${selected ? 'var(--primary)' : 'var(--border)'}`,
                              color: selected ? 'white' : 'var(--text)',
                            }}
                          >
                            {rating === 'any' ? 'Any' : `${rating}`}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-surface p-4">
                    <div className="mb-2 text-sm font-semibold text-text">Min. Completed Projects</div>
                    <div className="flex flex-wrap gap-2">
                      {['any', '5+', '10+', '20+'].map((projects) => {
                        const selected = formData.min_projects === projects
                        return (
                          <button
                            key={projects}
                            type="button"
                            onClick={() => setField('min_projects', projects as ProjectFormData['min_projects'])}
                            className="rounded-full px-3 py-1.5 text-xs font-semibold"
                            style={{
                              background: selected ? 'var(--primary)' : 'var(--card)',
                              border: `1px solid ${selected ? 'var(--primary)' : 'var(--border)'}`,
                              color: selected ? 'white' : 'var(--text)',
                            }}
                          >
                            {projects === 'any' ? 'Any' : projects}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {[
                    {
                      key: 'gst_required' as const,
                      label: 'GST Registration',
                      helper: 'Filter to GST registered contractors only',
                    },
                    {
                      key: 'bocw_required' as const,
                      label: 'BOCW License',
                      helper: 'Building & Other Construction Workers license',
                    },
                    {
                      key: 'insurance_required' as const,
                      label: 'Insurance Required',
                      helper: 'Site insurance or CAR policy',
                    },
                  ].map((item) => (
                    <div key={item.key} className="rounded-xl border border-border/70 bg-surface p-4 md:col-span-1">
                      <div className="mb-2 text-sm font-semibold text-text">{item.label}</div>
                      <button
                        type="button"
                        onClick={() => setField(item.key, !formData[item.key])}
                        className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                        style={{ background: formData[item.key] ? 'var(--primary)' : 'var(--muted)' }}
                        aria-label={item.label}
                      >
                        <span
                          className="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                          style={{ transform: `translateX(${formData[item.key] ? '24px' : '4px'})` }}
                        />
                      </button>
                      <p className="mt-2 text-xs text-muted">{item.helper}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">Note to Contractors</label>
                <textarea
                  rows={3}
                  value={formData.note_to_contractors}
                  onChange={(e) => setField('note_to_contractors', e.target.value.slice(0, 300))}
                  placeholder="Share any important details contractors should know before applying. E.g. site access timings, parking availability, special tools required..."
                  className="w-full rounded-xl border border-border/70 bg-surface px-4 py-3 text-sm text-text outline-none focus:border-primary"
                />
                <p className="mt-1 text-right text-xs text-muted">{formData.note_to_contractors.length}/300</p>
              </div>

              <div>
                <h3 className="mb-3 text-base font-bold text-text">Project Visibility</h3>
                {formData.bidding_enabled && (
                  <p className="mb-3 text-xs text-muted">
                    Public visibility is required when bidding is enabled.
                    Disable bidding to switch to invite-only visibility.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setField('visibility', 'public')}
                    className="rounded-xl border p-4 text-left"
                    style={{ borderColor: formData.visibility === 'public' ? 'var(--primary)' : 'var(--border)' }}
                  >
                    <p className="text-sm font-semibold text-text"> Public Project</p>
                    <p className="mt-1 text-xs text-muted">All verified contractors matching your requirements can find and apply.</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (formData.bidding_enabled) return
                      setField('visibility', 'private')
                    }}
                    disabled={formData.bidding_enabled}
                    className="rounded-xl border p-4 text-left"
                    style={{
                      borderColor: formData.visibility === 'private' ? 'var(--primary)' : 'var(--border)',
                      opacity: formData.bidding_enabled ? 0.5 : 1,
                      cursor: formData.bidding_enabled ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <p className="text-sm font-semibold text-text"> Private / Invite Only</p>
                    <p className="mt-1 text-xs text-muted">Only contractors you personally invite can see and apply.</p>
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-8 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={animateBackward}
                className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-surface px-5 py-3 text-sm font-semibold text-text hover:border-primary/40"
              >
                <ChevronLeft className="h-4 w-4" /> Back
              </button>

              <button
                type="button"
                onClick={animateForward}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white hover:opacity-95"
              >
                Next: Review & Post <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {currentStep === 4 && (
          <section className="space-y-6">
            <div className="rounded-xl border border-border/70 bg-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-text">Project Summary</h3>
                <button
                  type="button"
                  onClick={() => animateToStep(1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold text-text hover:border-primary/40"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              </div>
              <div className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm md:grid-cols-2">
                <p><span className="text-muted">Project Title:</span> <span className="font-medium text-text">{formData.title || '—'}</span></p>
                <p><span className="text-muted">Type:</span> <span className="font-medium text-text">{projectTypeOptions.find((p) => p.value === formData.project_type)?.icon || '—'} {projectTypeOptions.find((p) => p.value === formData.project_type)?.label || '—'}</span></p>
                <p><span className="text-muted">Location:</span> <span className="font-medium text-text">{[formData.city, formData.state, formData.pincode].filter(Boolean).join(', ') || '—'}</span></p>
                <p><span className="text-muted">Budget:</span> <span className="font-medium text-text">{formatINR(formData.total_amount || 0)}</span></p>
                <p><span className="text-muted">Timeline:</span> <span className="font-medium text-text">{toDateLabel(formData.start_date)} → {toDateLabel(formData.end_date)} ({Math.max(durationDays, 0)} days)</span></p>
                <p><span className="text-muted">Bidding:</span> <span className="font-medium text-text">{formData.bidding_enabled ? 'Enabled' : 'Disabled (Invite only)'}</span></p>
                <p><span className="text-muted">Bid Deadline:</span> <span className="font-medium text-text">{formData.bidding_enabled ? bidDeadlinePreview : 'Not applicable'}</span></p>
                <p><span className="text-muted">Minimum Bid:</span> <span className="font-medium text-text">{formData.minimum_bid_amount !== null ? formatINR(formData.minimum_bid_amount) : 'Not set'}</span></p>
                <div className="md:col-span-2">
                  <span className="text-muted">Description:</span>
                  <LongText text={formData.description} emptyText="—" collapsedChars={180} className="mt-1 font-medium text-text" />
                </div>
                <div className="md:col-span-2">
                  <span className="text-muted">Special Notes:</span>
                  <LongText text={formData.special_requirements} emptyText="None" collapsedChars={180} className="mt-1 font-medium text-text" />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-text">Milestone Breakdown</h3>
                <button
                  type="button"
                  onClick={() => animateToStep(2)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold text-text hover:border-primary/40"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-left text-muted">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">Milestone</th>
                      <th className="py-2 pr-2">Amount</th>
                      <th className="py-2 pr-2">% of Budget</th>
                      <th className="py-2">Deadline</th>
                    </tr>
                  </thead>
                  <tbody>
                    {formData.milestones.map((milestone, index) => (
                      <tr key={milestone.id} className="border-b border-border/70 text-text">
                        <td className="py-2 pr-2">{index + 1}</td>
                        <td className="py-2 pr-2">{milestone.title}</td>
                        <td className="py-2 pr-2">{formatINR(milestone.amount)}</td>
                        <td className="py-2 pr-2">{formData.total_amount ? ((milestone.amount / formData.total_amount) * 100).toFixed(2) : '0.00'}%</td>
                        <td className="py-2">{toDateLabel(milestone.deadline)}</td>
                      </tr>
                    ))}
                    <tr className="font-semibold text-text">
                      <td className="pt-3">Total</td>
                      <td className="pt-3">—</td>
                      <td className="pt-3">{formatINR(allocated)}</td>
                      <td className="pt-3">100%</td>
                      <td className="pt-3">—</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-text">Contractor Requirements</h3>
                <button
                  type="button"
                  onClick={() => animateToStep(3)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold text-text hover:border-primary/40"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              </div>

              <div className="mb-4 flex flex-wrap gap-2">
                {formData.specializations.length > 0 ? formData.specializations.map((tag) => (
                  <span key={tag} className="rounded-full border border-primary px-3 py-1 text-xs font-medium text-primary">{tag}</span>
                )) : <span className="text-sm text-muted">No specific specializations selected.</span>}
              </div>

              <div className="grid grid-cols-1 gap-2 text-sm md:grid-cols-2">
                <p><span className="text-muted">Min Rating:</span> <span className="text-text">{formData.min_rating}</span></p>
                <p><span className="text-muted">Min Projects:</span> <span className="text-text">{formData.min_projects}</span></p>
                <p><span className="text-muted">GST Required:</span> <span className="text-text">{formData.gst_required ? 'Yes' : 'No'}</span></p>
                <p><span className="text-muted">BOCW:</span> <span className="text-text">{formData.bocw_required ? 'Yes' : 'No'}</span></p>
                <p><span className="text-muted">Insurance:</span> <span className="text-text">{formData.insurance_required ? 'Yes' : 'No'}</span></p>
                <p><span className="text-muted">Visibility:</span> <span className="text-text">{formData.bidding_enabled ? 'public' : formData.visibility}</span></p>
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-6" style={{ background: 'color-mix(in oklab, var(--primary), var(--card) 92%)' }}>
              <h3 className="mb-3 text-lg font-bold text-text"> How payments work on DROITS</h3>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between"><span className="text-muted">Project Budget:</span><span className="font-semibold text-text">{formatINR(formData.total_amount)}</span></div>
                <div className="flex items-center justify-between"><span className="text-muted">DROITS Platform Fee:</span><span className="font-semibold text-text">2.5% = {formatINR(formData.total_amount * 0.025)}</span></div>
                <div className="flex items-center justify-between"><span className="text-muted">TDS (approx):</span><span className="font-semibold text-text">1-2% per milestone</span></div>
                <div className="flex items-center justify-between"><span className="text-muted">Net to Contractor:</span><span className="font-semibold text-text">approx. {formatINR(formData.total_amount * 0.965)}</span></div>
              </div>

              <div
                className="mt-4 rounded-lg border p-3 text-sm"
                style={{
                  borderColor: 'color-mix(in oklab, var(--red), transparent 55%)',
                  background: 'color-mix(in oklab, var(--red), transparent 92%)',
                }}
              >
                ℹ You will fund {formatINR(formData.total_amount)} into the DROITS escrow account after posting. The platform fee is NOT charged separately — it&apos;s automatically deducted when each milestone payment is released to the contractor.
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-6">
              <label className="flex items-start gap-3 text-sm text-text">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked)
                    if (e.target.checked) setTermsError('')
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-border"
                />
                <span>
                  I agree to DROITS Builder Terms of Service, Escrow Policy, and Dispute Resolution Policy
                  {' '}
                  <a href="#" target="_blank" rel="noreferrer" className="font-semibold text-primary">Terms of Service</a>,{' '}
                  <a href="#" target="_blank" rel="noreferrer" className="font-semibold text-primary">Escrow Policy</a>,{' '}
                  <a href="#" target="_blank" rel="noreferrer" className="font-semibold text-primary">Dispute Resolution Policy</a>
                </span>
              </label>
              {termsError && <p className="mt-2 text-xs" style={{ color: 'var(--red)' }}>{termsError}</p>}
            </div>

            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmit}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : ''}
                {isSubmitting ? 'Posting project...' : 'Post Project & Fund Escrow Later'}
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmit}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary bg-transparent px-5 py-4 text-sm font-bold text-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : ''}
                {isSubmitting ? 'Posting project...' : 'Post & Fund Escrow Now →'}
              </button>
            </div>

            <div className="flex justify-start">
              <button
                type="button"
                onClick={animateBackward}
                className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-surface px-5 py-3 text-sm font-semibold text-text hover:border-primary/40"
              >
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
