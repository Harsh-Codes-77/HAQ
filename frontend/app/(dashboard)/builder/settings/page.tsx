'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Camera, ShieldCheck, Landmark, Lock, User as UserIcon, X } from 'lucide-react'
import { useSettings } from '@/hooks/useSettings'

const resolveApiBase = () => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

const API_BASE = resolveApiBase()
const authHeaders = (id?: string | null) => (id ? { Authorization: `Bearer ${id}` } : {})

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh',
  'Lakshadweep', 'Puducherry',
]

type TabKey = 'profile' | 'kyc' | 'bank' | 'security'

type IfscInfo = {
  bank: string
  branch: string
  city: string
  state: string
}

const maskPan = (pan?: string | null) => {
  if (!pan) return 'Not provided'
  const normalized = pan.toUpperCase()
  if (normalized.length < 10) return `${normalized.slice(0, 3)}XXXX${normalized.slice(-2)}`
  return `${normalized.slice(0, 5)}XXXX${normalized.slice(-1)}`
}

const maskGst = (gst?: string | null) => {
  if (!gst) return 'Not provided'
  const normalized = gst.toUpperCase()
  if (normalized.length <= 8) return `${normalized.slice(0, 2)}XXXX${normalized.slice(-2)}`
  return `${normalized.slice(0, 4)}XXXX${normalized.slice(-4)}`
}

function ChangePhoneModal({
  isOpen,
  currentPhone,
  onClose,
}: {
  isOpen: boolean
  currentPhone: string
  onClose: () => void
}) {
  const [nextPhone, setNextPhone] = useState('')

  useEffect(() => {
    if (isOpen) setNextPhone('')
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-syne text-xl font-bold text-text">Change Phone Number</h3>
          <button type="button" onClick={onClose} className="rounded p-1 text-muted hover:bg-surface hover:text-text">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-sm text-muted">Current: {currentPhone || 'Not available'}</p>
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-border/70 bg-surface px-3">
          <span className="text-sm text-muted">+91</span>
          <input
            type="tel"
            value={nextPhone}
            onChange={(event) => setNextPhone(event.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="Enter new number"
            className="h-10 flex-1 bg-transparent text-sm text-text outline-none"
          />
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-border/70 px-4 py-2 text-sm text-muted">Cancel</button>
          <button
            type="button"
            onClick={() => {
              toast('Phone change verification flow coming soon')
              onClose()
            }}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-[#0B0F14]"
          >
            Request Change
          </button>
        </div>
      </div>
    </div>
  )
}

export default function BuilderSettingsPage() {
  const { user } = useUser()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { profile, loading, error, refetch } = useSettings()

  const [activeTab, setActiveTab] = useState<TabKey>('profile')

  const [fullName, setFullName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [bio, setBio] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')

  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [showPhoneModal, setShowPhoneModal] = useState(false)

  const [editingBank, setEditingBank] = useState(false)
  const [accountHolder, setAccountHolder] = useState('')
  const [bankName, setBankName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('')
  const [ifsc, setIfsc] = useState('')
  const [accountType, setAccountType] = useState<'savings' | 'current' | 'od'>('savings')
  const [ifscInfo, setIfscInfo] = useState<IfscInfo | null>(null)
  const [ifscLoading, setIfscLoading] = useState(false)

  const [showOtpModal, setShowOtpModal] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [savingBank, setSavingBank] = useState(false)

  useEffect(() => {
    if (!profile) return

    setFullName(profile.full_name || '')
    setCompanyName(profile.company_name || '')
    setCity(profile.city || '')
    setStateName(profile.state || '')
    setBio(profile.bio || '')
    setPhotoUrl(profile.profile_photo_url || '')

    setAccountHolder(profile.bank_account_holder || profile.full_name || '')
    setBankName(profile.bank_name || '')
    setAccountNumber('')
    setConfirmAccountNumber('')
    setIfsc(profile.bank_ifsc || '')
    setAccountType((profile.bank_account_type as 'savings' | 'current' | 'od' | null) || 'savings')
    setEditingBank(!profile.bank_account_masked)
  }, [profile])

  useEffect(() => {
    if (!ifsc || ifsc.length !== 11) {
      setIfscInfo(null)
      return
    }

    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      setIfscInfo(null)
      return
    }

    setIfscLoading(true)
    axios
      .get<IfscInfo>(`${API_BASE}/utils/ifsc/${ifsc}`)
      .then((res) => setIfscInfo(res.data))
      .catch(() => setIfscInfo(null))
      .finally(() => setIfscLoading(false))
  }, [ifsc])

  const initials = useMemo(() => {
    const source = fullName || profile?.full_name || 'Builder'
    return source
      .split(' ')
      .map((segment) => segment[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
  }, [fullName, profile?.full_name])

  const hasBankDetails = Boolean(profile?.bank_account_masked)
  const twoFactorEnabled = Boolean((user as any)?.twoFactorEnabled)

  const uploadAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !user?.id) return

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file.')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Profile photo must be under 5MB.')
      return
    }

    setUploadingPhoto(true)

    try {
      const form = new FormData()
      form.append('file', file)

      const res = await axios.post<{ url: string }>(`${API_BASE}/uploads/avatar`, form, {
        headers: authHeaders(user.id),
      })

      setPhotoUrl(res.data.url)
      toast.success('Profile photo updated ')
      refetch()
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to upload profile photo')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const saveProfile = async () => {
    if (!user?.id) return

    if (!fullName.trim() || !city.trim() || !stateName.trim()) {
      toast.error('Full Name, City, and State are required.')
      return
    }

    setSavingProfile(true)

    try {
      await axios.put(
        `${API_BASE}/settings/profile`,
        {
          full_name: fullName.trim(),
          company_name: companyName.trim() || null,
          city: city.trim(),
          state: stateName.trim(),
          bio: bio.trim() || null,
        },
        { headers: authHeaders(user.id) },
      )
      toast.success('Profile updated ')
      refetch()
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save. Please try again.')
    } finally {
      setSavingProfile(false)
    }
  }

  const validateBankForm = () => {
    if (!accountHolder.trim() || !bankName.trim() || !accountNumber.trim() || !confirmAccountNumber.trim() || !ifsc.trim()) {
      return 'All bank fields are required.'
    }
    if (!/^\d{9,18}$/.test(accountNumber)) {
      return 'Account number must be 9-18 digits.'
    }
    if (accountNumber !== confirmAccountNumber) {
      return 'Account number and confirm account number do not match.'
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      return 'Invalid IFSC format. Example: HDFC0123456'
    }
    return null
  }

  const requestBankSave = () => {
    const validationError = validateBankForm()
    if (validationError) {
      toast.error(validationError)
      return
    }

    console.log('[BANK OTP] Mock OTP sent:', '123456')
    setOtpCode('')
    setShowOtpModal(true)
  }

  const confirmBankSave = async () => {
    if (!user?.id) return

    if (otpCode !== '123456') {
      toast.error('Invalid OTP. Use 123456 for test mode.')
      return
    }

    setSavingBank(true)
    try {
      await axios.put(
        `${API_BASE}/settings/bank`,
        {
          account_holder: accountHolder.trim(),
          bank_name: bankName.trim(),
          account_number: accountNumber,
          ifsc,
          account_type: accountType,
        },
        { headers: authHeaders(user.id) },
      )

      toast.success('Bank details saved securely ')
      setShowOtpModal(false)
      setEditingBank(false)
      refetch()
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save bank details')
    } finally {
      setSavingBank(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-surface" />
        <div className="h-56 animate-pulse rounded-xl border border-border/70 bg-card" />
      </div>
    )
  }

  if (error || !profile) {
    return <div className="rounded-xl border border-red/30 bg-red/10 p-4 text-sm text-red"> {error || 'Failed to load settings'}</div>
  }

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h2 className="font-syne text-2xl font-bold text-text">Settings</h2>
        <p className="text-sm text-muted">Manage your account and preferences</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'profile', label: ' Profile' },
          { key: 'kyc', label: ' KYC & Verification' },
          { key: 'bank', label: ' Bank Details' },
          { key: 'security', label: ' Security' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as TabKey)}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
              activeTab === tab.key
                ? 'border-primary bg-primary text-white'
                : 'border-border bg-card text-muted hover:text-text'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'profile' && (
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.5fr_1fr]">
          <div className="rounded-xl border border-border/70 bg-card p-5">
            <div className="mb-4 flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-border/70 bg-surface text-sm font-bold text-text">
                {photoUrl ? <img src={photoUrl} alt="Profile" className="h-full w-full object-cover" /> : initials}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/70 px-3 py-1.5 text-sm text-muted hover:text-text"
                  disabled={uploadingPhoto}
                >
                  <Camera className="h-4 w-4" /> {uploadingPhoto ? 'Uploading...' : 'Change Photo'}
                </button>
                <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={uploadAvatar} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs text-muted">Full Name *</label>
                <input
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs text-muted">Company Name</label>
                <input
                  value={companyName}
                  onChange={(event) => setCompanyName(event.target.value)}
                  placeholder="e.g. Sharma Constructions Pvt Ltd"
                  className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs text-muted">Phone Number</label>
                <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-surface px-3">
                  <span className="text-sm text-muted">+91</span>
                  <input
                    value={(profile.phone || '').replace(/^\+91\s?/, '')}
                    disabled
                    className="h-10 flex-1 bg-transparent text-sm text-muted outline-none"
                  />
                  <button type="button" onClick={() => setShowPhoneModal(true)} className="text-xs font-semibold text-primary">Change</button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-muted">City *</label>
                <input
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-muted">State *</label>
                <select
                  value={stateName}
                  onChange={(event) => setStateName(event.target.value)}
                  className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none"
                >
                  <option value="">Select state</option>
                  {INDIAN_STATES.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs text-muted">Bio</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(event) => setBio(event.target.value.slice(0, 300))}
                  placeholder="Tell contractors about yourself and your projects..."
                  className="w-full rounded-xl border border-border/70 bg-surface px-3 py-2 text-sm text-text outline-none"
                />
                <p className="mt-1 text-right text-xs text-muted">{bio.length}/300</p>
              </div>
            </div>

            <button
              type="button"
              onClick={saveProfile}
              disabled={savingProfile}
              className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-[#0B0F14] disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>

          <aside className="rounded-xl border border-border/70 bg-card p-5">
            <h3 className="font-syne text-lg font-bold text-text">How contractors see you</h3>
            <div className="mt-4 rounded-xl border border-border/70 bg-surface p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-border/70 bg-card text-sm font-bold text-text">
                  {photoUrl ? <img src={photoUrl} alt="Avatar" className="h-full w-full object-cover" /> : initials}
                </div>
                <div>
                  <p className="font-semibold text-text">{fullName || 'Your name'}</p>
                  {companyName && <p className="text-sm text-muted">{companyName}</p>}
                </div>
              </div>
              <p className="mt-3 text-sm text-muted"> {city || 'City'}, {stateName || 'State'}</p>
              <p className="mt-2 text-sm text-muted">{bio || 'No bio added yet.'}</p>
              <span className="mt-3 inline-flex rounded-full bg-green/15 px-2 py-0.5 text-xs font-semibold text-green">DROITS Builder </span>
            </div>
          </aside>
        </section>
      )}

      {activeTab === 'kyc' && (
        <section className="space-y-4">
          <div>
            <h3 className="font-syne text-xl font-bold text-text">Identity Verification Status</h3>
            <p className="text-sm text-muted">DROITS verifies all users to ensure platform safety.</p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <article className="rounded-xl border border-border/70 bg-card p-4">
              <p className="text-2xl"></p>
              <p className="mt-1 font-semibold text-text">Aadhaar Verification</p>
              {profile.aadhaar_verified ? (
                <p className="mt-1 text-sm text-green"> Verified • ••••••••{(profile.phone || '0000').slice(-4)}</p>
              ) : (
                <p className="mt-1 text-sm text-red"> Not Verified</p>
              )}
              {!profile.aadhaar_verified && (
                <button type="button" onClick={() => toast('Coming soon — Aadhaar eKYC integration')} className="mt-3 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-[#0B0F14]">
                  Verify Now
                </button>
              )}
            </article>

            <article className="rounded-xl border border-border/70 bg-card p-4">
              <p className="text-2xl"></p>
              <p className="mt-1 font-semibold text-text">PAN Card</p>
              <p className={`mt-1 text-sm ${profile.pan_verified ? 'text-green' : 'text-red'}`}>{profile.pan_verified ? ' Verified' : ' Not Verified'}</p>
              <p className="text-xs text-muted">{maskPan(profile.pan_number)}</p>
              <button type="button" onClick={() => toast('PAN verification update flow coming soon')} className="mt-3 rounded-lg border border-border/70 px-3 py-1.5 text-xs text-muted">Verify / Update</button>
            </article>

            <article className="rounded-xl border border-border/70 bg-card p-4">
              <p className="text-2xl"></p>
              <p className="mt-1 font-semibold text-text">GST Registration</p>
              <p className={`mt-1 text-sm ${profile.gst_number ? 'text-green' : 'text-red'}`}>{profile.gst_number ? ' Added' : ' Not Added'}</p>
              <p className="text-xs text-muted">{maskGst(profile.gst_number)}</p>
              <p className="mt-1 text-xs text-muted">Required for projects above ₹20 lakhs</p>
              <button type="button" onClick={() => toast('GST integration coming soon')} className="mt-3 rounded-lg border border-border/70 px-3 py-1.5 text-xs text-muted">{profile.gst_number ? 'Update GST' : 'Add GST'}</button>
            </article>

            <article className="rounded-xl border border-border/70 bg-card p-4">
              <p className="text-2xl"></p>
              <p className="mt-1 font-semibold text-text">Bank Account</p>
              <p className={`mt-1 text-sm ${profile.bank_account_masked ? 'text-green' : 'text-red'}`}>{profile.bank_account_masked ? ' Verified' : ' Not Added'}</p>
              <p className="text-xs text-muted">{profile.bank_account_masked || 'Used for refunds if project is cancelled'}</p>
              <button type="button" onClick={() => setActiveTab('bank')} className="mt-3 rounded-lg border border-border/70 px-3 py-1.5 text-xs text-muted">
                {profile.bank_account_masked ? 'Update' : 'Add'} Bank Details
              </button>
            </article>
          </div>

          <div className="rounded-xl border border-border/70 bg-surface p-4 text-sm text-muted leading-relaxed">
             Your KYC documents are encrypted and stored securely. DROITS never shares your personal data with third parties. Compliance with DPDP Act 2023.
            <p className="mt-2">To update verified documents, contact: support@haq.in</p>
          </div>
        </section>
      )}

      {activeTab === 'bank' && (
        <section className="space-y-4">
          <div>
            <h3 className="font-syne text-xl font-bold text-text">Refund Bank Account</h3>
            <p className="text-sm text-muted">Used for escrow refunds if a project is cancelled.</p>
          </div>

          {!editingBank && hasBankDetails ? (
            <div className="rounded-xl border border-border/70 bg-card p-5">
              <p className="text-sm text-muted">Account Holder</p>
              <p className="text-text">{profile.bank_account_holder || '—'}</p>
              <p className="mt-2 text-sm text-muted">Bank</p>
              <p className="text-text">{profile.bank_name || '—'}</p>
              <p className="mt-2 text-sm text-muted">Account</p>
              <p className="text-text">{profile.bank_account_masked || '—'}</p>
              <p className="mt-2 text-sm text-muted">IFSC</p>
              <p className="text-text">{profile.bank_ifsc || '—'}</p>
              <p className="mt-2 text-sm text-muted">Type</p>
              <p className="text-text capitalize">{profile.bank_account_type || '—'}</p>

              <button type="button" onClick={() => setEditingBank(true)} className="mt-4 rounded-xl border border-border/70 px-4 py-2 text-sm text-muted hover:text-text">
                 Update Bank Details
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-border/70 bg-card p-5">
              {!hasBankDetails && (
                <div className="mb-4 rounded-xl border border-dashed border-border bg-surface p-4 text-center">
                  <Landmark className="mx-auto h-8 w-8 text-muted" />
                  <p className="mt-2 font-semibold text-text">No bank account added</p>
                  <p className="text-sm text-muted">Add your bank account for receiving refunds.</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-muted">Account Holder Name *</label>
                  <input value={accountHolder} onChange={(e) => setAccountHolder(e.target.value)} className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none" />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-muted">Bank Name *</label>
                  <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. HDFC Bank" className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none" />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-muted">Account Number *</label>
                  <input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 18))} className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none" />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-muted">Confirm Account Number *</label>
                  <input value={confirmAccountNumber} onChange={(e) => setConfirmAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 18))} className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none" />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-muted">IFSC Code *</label>
                  <input value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))} className="h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none" />
                  {ifscLoading && <p className="mt-1 text-xs text-muted">Looking up IFSC...</p>}
                  {ifscInfo && <p className="mt-1 text-xs text-muted"> {ifscInfo.bank}, {ifscInfo.branch}, {ifscInfo.city}</p>}
                </div>

                <div className="md:col-span-2">
                  <p className="mb-1 text-xs text-muted">Account Type</p>
                  <div className="flex flex-wrap gap-4 text-sm text-text">
                    {[
                      { key: 'savings', label: 'Savings' },
                      { key: 'current', label: 'Current' },
                      { key: 'od', label: 'OD Account' },
                    ].map((option) => (
                      <label key={option.key} className="inline-flex items-center gap-2">
                        <input
                          type="radio"
                          name="account_type"
                          checked={accountType === option.key}
                          onChange={() => setAccountType(option.key as 'savings' | 'current' | 'od')}
                          className="accent-primary"
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                {hasBankDetails && (
                  <button type="button" onClick={() => setEditingBank(false)} className="rounded-xl border border-border/70 px-4 py-2 text-sm text-muted">Cancel</button>
                )}
                <button type="button" onClick={requestBankSave} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-[#0B0F14]">Save Bank Details</button>
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'security' && (
        <section className="space-y-4">
          <div>
            <h3 className="font-syne text-xl font-bold text-text">Account Security</h3>
          </div>

          <article className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-text">Password</p>
                <p className="text-sm text-muted">Managed via Clerk</p>
              </div>
              <button type="button" onClick={() => window.open('https://accounts.clerk.dev/user/security', '_blank')} className="rounded-lg border border-border/70 px-3 py-1.5 text-sm text-muted hover:text-text">Change Password →</button>
            </div>
          </article>

          <article className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-text">Two-Factor Authentication</p>
                <p className="text-sm text-muted">{twoFactorEnabled ? 'Your account is protected with 2FA.' : 'Add an extra layer of security to your account.'}</p>
              </div>
              <button type="button" onClick={() => window.open('https://accounts.clerk.dev/user/security', '_blank')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${twoFactorEnabled ? 'border border-border/70 text-muted hover:text-text' : 'bg-primary text-[#0B0F14]'}`}>
                {twoFactorEnabled ? 'Manage 2FA' : 'Enable 2FA →'}
              </button>
            </div>
          </article>

          <article className="rounded-xl border border-border/70 bg-card p-4">
            <p className="font-semibold text-text">Active Sessions</p>
            <div className="mt-2 rounded-lg border border-border/70 bg-surface p-3 text-sm text-muted">
              <p> This device — Active now</p>
              <p className="text-xs">(Current session)</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Sign out of all other devices?')) {
                  window.open('https://accounts.clerk.dev/user/security', '_blank')
                }
              }}
              className="mt-3 rounded-lg border border-red/40 px-3 py-1.5 text-sm text-red hover:bg-red/10"
            >
              Sign Out All Other Devices
            </button>
          </article>

          <article className="rounded-xl border border-border/70 bg-card p-4 text-center text-sm text-muted">
            <p className="font-semibold text-text">Recent Login Activity</p>
            <p className="mt-2">Login history tracking will be available in the next update.</p>
          </article>
        </section>
      )}

      <ChangePhoneModal
        isOpen={showPhoneModal}
        currentPhone={profile.phone || 'Not available'}
        onClose={() => setShowPhoneModal(false)}
      />

      {showOtpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card p-5">
            <h3 className="font-syne text-xl font-bold text-text">Verify OTP</h3>
            <p className="mt-1 text-sm text-muted">Enter the OTP sent to your registered phone number. Test OTP: 123456</p>

            <input
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="mt-3 h-10 w-full rounded-xl border border-border/70 bg-surface px-3 text-sm text-text outline-none"
              placeholder="Enter 6-digit OTP"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowOtpModal(false)} className="rounded-xl border border-border/70 px-4 py-2 text-sm text-muted">Cancel</button>
              <button
                type="button"
                onClick={confirmBankSave}
                disabled={savingBank}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-[#0B0F14] disabled:opacity-60"
              >
                {savingBank ? 'Verifying...' : 'Verify & Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/70 bg-surface p-4 text-xs text-muted leading-relaxed">
        <ShieldCheck className="mr-1 inline h-4 w-4" />
        Security-sensitive data is stored with additional protection. For document updates, contact support@haq.in.
      </div>
    </div>
  )
}
