'use client'

import { useRef, useState, useEffect } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { Settings, Save, AlertTriangle, ShieldCheck, Zap, Power } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AdminGuard } from '@/components/ui/AdminGuard'

interface PlatformSettings {
  id: string
  platform_fee_percentage: number
  minimun_project_value: number
  dispute_timeout_days: number
  maintenance_mode: boolean
  kyc_required: boolean
  auto_release_escrow: boolean
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
const DUMMY_SETTINGS_STORAGE_KEY = 'haq_admin_settings_dummy'

const DEFAULT_SETTINGS: PlatformSettings = {
  id: 'default',
  platform_fee_percentage: 2.5,
  minimun_project_value: 50000,
  dispute_timeout_days: 14,
  maintenance_mode: false,
  kyc_required: true,
  auto_release_escrow: false,
}

const toSafeNumber = (value: unknown, fallback: number) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const sanitizeSettings = (raw: Partial<PlatformSettings> | null | undefined): PlatformSettings => ({
  id: raw?.id || DEFAULT_SETTINGS.id,
  platform_fee_percentage: toSafeNumber(raw?.platform_fee_percentage, DEFAULT_SETTINGS.platform_fee_percentage),
  minimun_project_value: Math.max(0, Math.floor(toSafeNumber(raw?.minimun_project_value, DEFAULT_SETTINGS.minimun_project_value))),
  dispute_timeout_days: Math.max(1, Math.floor(toSafeNumber(raw?.dispute_timeout_days, DEFAULT_SETTINGS.dispute_timeout_days))),
  maintenance_mode: Boolean(raw?.maintenance_mode),
  kyc_required: raw?.kyc_required ?? DEFAULT_SETTINGS.kyc_required,
  auto_release_escrow: raw?.auto_release_escrow ?? DEFAULT_SETTINGS.auto_release_escrow,
})

export default function AdminSettingsPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()

  const [settings, setSettings] = useState<PlatformSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Form State
  const [formData, setFormData] = useState<PlatformSettings>(DEFAULT_SETTINGS)

  useEffect(() => {
    const fetchSettings = async () => {
      if (!user?.id) return
      setLoading(true)
      try {
        if (USE_DUMMY_DATA) {
          const cached = localStorage.getItem(DUMMY_SETTINGS_STORAGE_KEY)
          const parsed = cached ? (JSON.parse(cached) as Partial<PlatformSettings>) : null
          const safe = sanitizeSettings(parsed)
          setSettings(safe)
          setFormData(safe)
          return
        }

        const res = await axios.get(`${API_URL}/api/admin/settings`, {
          headers: { Authorization: `Bearer ${user.id}` }
        })
        if (res.data.message === 'stub') {
          // Keep defaults
          setSettings(DEFAULT_SETTINGS)
          setFormData(DEFAULT_SETTINGS)
        } else {
          const safe = sanitizeSettings(res.data.settings)
          setSettings(safe)
          setFormData(safe)
        }
      } catch (err) {
        toast.error('Failed to load settings')
      } finally {
        setLoading(false)
      }
    }
    fetchSettings()
  }, [user?.id])

  useGSAP(() => {
    if (loading) return
    gsap.fromTo('.setting-block', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.1, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading] })

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (USE_DUMMY_DATA) {
        localStorage.setItem(DUMMY_SETTINGS_STORAGE_KEY, JSON.stringify(formData))
      } else {
        await axios.put(`${API_URL}/api/admin/settings`, formData, {
          headers: { Authorization: `Bearer ${user?.id}` }
        })
      }
      toast.success('Platform settings updated successfully')
      setSettings(formData)
    } catch (err) {
      let message = 'Failed to update settings'
      if (axios.isAxiosError(err)) {
        message = String(err.response?.data?.error || err.response?.data?.message || err.message)
      }
      toast.error(message)
      if (settings) setFormData(settings) // revert on fail
    } finally {
      setSaving(false)
    }
  }

  const handleChange = <K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K]) => {
    setFormData(prev => ({ ...prev, [key]: value }))
  }

  const handleNumberChange = (
    key: 'platform_fee_percentage' | 'minimun_project_value' | 'dispute_timeout_days',
    value: string
  ) => {
    if (value.trim() === '') return
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return

    if (key === 'platform_fee_percentage') {
      handleChange(key, parsed)
      return
    }

    if (key === 'dispute_timeout_days') {
      handleChange(key, Math.max(1, Math.floor(parsed)))
      return
    }

    handleChange(key, Math.max(0, Math.floor(parsed)))
  }

  return (
    <AdminGuard allowedRoles={['super_admin']}>
      <div ref={containerRef} className="max-w-4xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="border-b border-border/50 pb-6 flex justify-between items-end">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-slate-500/10 flex items-center justify-center">
                <Settings className="w-4 h-4 text-slate-400" />
              </div>
              <span className="text-xs font-mono font-semibold text-slate-400 uppercase tracking-widest">System Configuration</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">Platform Settings</h1>
            <p className="text-muted text-sm mt-1">Configure global parameters, fees, and feature toggles.</p>
          </div>
          
          <button 
            onClick={handleSave}
            disabled={saving || JSON.stringify(formData) === JSON.stringify(settings)}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-bg rounded-xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_4px_14px_rgba(245,166,35,0.2)]"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>

        {loading ? (
           <div className="flex justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin"/></div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
             
             {/* Core Financials */}
             <div className="setting-block bg-surface border border-border/60 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-6 border-b border-border/50 pb-4">
                   <Zap className="w-5 h-5 text-primary" />
                   <h2 className="font-syne font-bold text-xl text-text">Financial Parameters</h2>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   <div className="space-y-2">
                     <label className="text-xs font-mono font-bold uppercase tracking-wider text-muted flex justify-between">
                        <span>Platform Fee (%)</span>
                        <span className="text-primary">{formData.platform_fee_percentage}%</span>
                     </label>
                     <input 
                        type="number" 
                        step="0.1"
                        value={formData.platform_fee_percentage}
                      onChange={(e) => handleNumberChange('platform_fee_percentage', e.target.value)}
                        className="w-full bg-card border border-border/50 rounded-xl px-4 py-3 text-text focus:outline-none focus:border-primary/50 transition-colors"
                     />
                     <p className="text-[10px] text-muted">Amount deducted from builder deposits before escrow.</p>
                   </div>
                   
                   <div className="space-y-2">
                     <label className="text-xs font-mono font-bold uppercase tracking-wider text-muted flex justify-between">
                        <span>Min Project Value (₹)</span>
                        <span className="text-primary">₹{(formData.minimun_project_value).toLocaleString()}</span>
                     </label>
                     <input 
                        type="number" 
                        value={formData.minimun_project_value}
                      onChange={(e) => handleNumberChange('minimun_project_value', e.target.value)}
                        className="w-full bg-card border border-border/50 rounded-xl px-4 py-3 text-text focus:outline-none focus:border-primary/50 transition-colors font-mono"
                     />
                     <p className="text-[10px] text-muted">Minimum allowable total amount for new projects.</p>
                   </div>
                   
                   <div className="space-y-2">
                     <label className="text-xs font-mono font-bold uppercase tracking-wider text-muted flex justify-between">
                        <span>Dispute Timeout (Days)</span>
                        <span className="text-primary">{formData.dispute_timeout_days} Days</span>
                     </label>
                     <input 
                        type="number" 
                        value={formData.dispute_timeout_days}
                      onChange={(e) => handleNumberChange('dispute_timeout_days', e.target.value)}
                        className="w-full bg-card border border-border/50 rounded-xl px-4 py-3 text-text focus:outline-none focus:border-primary/50 transition-colors"
                     />
                     <p className="text-[10px] text-muted">Days before an unresolved milestone auto-releases to contractor.</p>
                   </div>
                </div>
             </div>

             {/* Toggles */}
             <div className="setting-block bg-surface border border-border/60 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-6 border-b border-border/50 pb-4">
                   <ShieldCheck className="w-5 h-5 text-green" />
                   <h2 className="font-syne font-bold text-xl text-text">Security & Compliance</h2>
                </div>
                
                <div className="space-y-4">
                   <div className="flex items-center flex-row justify-between p-4 rounded-xl border border-border/50 bg-card hover:border-border transition-colors">
                      <div>
                         <h4 className="font-syne font-bold text-text">Strict KYC Requirement</h4>
                         <p className="text-xs text-muted max-w-sm mt-1">If enabled, users cannot post projects or accept bids without a verified KYC badge.</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" checked={formData.kyc_required} onChange={(e) => handleChange('kyc_required', e.target.checked)} className="sr-only peer" />
                        <div className="w-11 h-6 bg-border/50 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green"></div>
                      </label>
                   </div>
                   
                   <div className="flex items-center flex-row justify-between p-4 rounded-xl border border-border/50 bg-card hover:border-border transition-colors">
                      <div>
                         <h4 className="font-syne font-bold text-text">Auto-Release Escrow</h4>
                         <p className="text-xs text-muted max-w-sm mt-1">If enabled, approved milestones bypass admin secondary approval and transfer instantly.</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" checked={formData.auto_release_escrow} onChange={(e) => handleChange('auto_release_escrow', e.target.checked)} className="sr-only peer" />
                        <div className="w-11 h-6 bg-border/50 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                      </label>
                   </div>
                </div>
             </div>

             {/* Danger Zone */}
             <div className="setting-block bg-red/5 border border-red/20 rounded-2xl p-6 relative overflow-hidden">
                <div className="absolute -right-4 -top-4 opacity-5 pointer-events-none">
                   <AlertTriangle className="w-48 h-48 text-red" />
                </div>
                <div className="flex items-center gap-2 mb-6 border-b border-red/20 pb-4 relative z-10">
                   <Power className="w-5 h-5 text-red" />
                   <h2 className="font-syne font-bold text-xl text-red">Danger Zone</h2>
                </div>
                
                <div className="flex items-center flex-row justify-between p-4 rounded-xl border border-red/20 bg-card/50 relative z-10">
                   <div>
                      <h4 className="font-syne font-bold text-red">Maintenance Mode</h4>
                      <p className="text-xs text-red/70 max-w-sm mt-1">Lock down the entire platform. Only Super Admins can log in while active.</p>
                   </div>
                   <label className="relative inline-flex items-center cursor-pointer">
                     <input type="checkbox" checked={formData.maintenance_mode} onChange={(e) => handleChange('maintenance_mode', e.target.checked)} className="sr-only peer" />
                     <div className="w-11 h-6 bg-border/50 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red"></div>
                   </label>
                </div>
             </div>

          </form>
        )}
      </div>
    </AdminGuard>
  )
}
