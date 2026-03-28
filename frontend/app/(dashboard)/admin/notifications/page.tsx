'use client'

import { useRef, useState, useEffect } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { useUser } from '@clerk/nextjs'
import { Bell, Send, Users, User, HardHat, AlertCircle, Info, CheckCircle2 } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { AdminGuard } from '@/components/ui/AdminGuard'
import LongText from '@/components/ui/LongText'

interface BroadcastLog {
  id: string
  title: string
  message: string
  target_audience: 'all' | 'builders' | 'contractors'
  type: 'info' | 'success' | 'alert'
  sent_by_name: string
  sent_at: string
}

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'
const TITLE_MAX_LENGTH = 120
const MESSAGE_MAX_LENGTH = 3000

export default function AdminNotificationsPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { user } = useUser()

  const [logs, setLogs] = useState<BroadcastLog[]>([])
  const [loading, setLoading] = useState(true)
  
  // Composer State
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [target, setTarget] = useState<'all' | 'builders' | 'contractors'>('all')
  const [type, setType] = useState<'info' | 'success' | 'alert'>('info')
  const [sending, setSending] = useState(false)

  const fetchLogs = async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const res = USE_DUMMY_DATA
        ? { data: { message: 'stub' } }
        : await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/notifications`, {
            headers: { Authorization: `Bearer ${user.id}` }
          })
      if (res.data.message === 'stub') {
        setLogs([
          {
            id: 'notif_1', title: 'System Maintenance Window', message: 'Platform will be undergoing maintenance on Saturday at 2 AM IST. Escrow transfers might be delayed by 2 hours.', target_audience: 'all', type: 'info', sent_by_name: 'Root Admin', sent_at: new Date(Date.now() - 86400000).toISOString()
          },
          {
            id: 'notif_2', title: 'New TDS Guidelines', message: 'TDS deduction has been updated slightly as per new guidelines. Please check standard operating procedures.', target_audience: 'builders', type: 'alert', sent_by_name: 'Finance Desk', sent_at: new Date(Date.now() - 7 * 86400000).toISOString()
          }
        ])
      } else {
         setLogs(res.data.logs)
      }
    } catch (err) {
      toast.error('Failed to load past broadcasts')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLogs()
  }, [user?.id])

  useGSAP(() => {
    gsap.fromTo('.panel', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.1, ease: 'power2.out' })
  }, { scope: containerRef, dependencies: [loading, logs] })

  const handleSend = async (e: React.FormEvent) => {
     e.preventDefault()
     if (!title.trim() || !message.trim()) return toast.error('Title and Message are required')
     setSending(true)
     try {
       if (!USE_DUMMY_DATA) {
         await axios.post(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/notifications`, {
           title, message, target_audience: target, type
         }, { headers: { Authorization: `Bearer ${user?.id}` } })
       }
       
       toast.success('Broadcast sent successfully')
       // fake append for stub
       setLogs([{
         id: `notif_${Date.now()}`, title, message, target_audience: target, type, sent_by_name: user?.fullName || 'Admin', sent_at: new Date().toISOString()
       }, ...logs])
       
       setTitle('')
       setMessage('')
       setTarget('all')
       setType('info')
     } catch (err) {
       toast.error('Failed to send broadcast')
     } finally {
       setSending(false)
     }
  }

  return (
    <AdminGuard allowedRoles={['super_admin']}>
      <div ref={containerRef} className="max-w-6xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="border-b border-border/50 pb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                <Bell className="w-4 h-4 text-primary" />
              </div>
              <span className="text-xs font-mono font-semibold text-primary uppercase tracking-widest">Communications</span>
            </div>
            <h1 className="font-syne font-bold text-3xl text-text">Notifications Center</h1>
            <p className="text-muted text-sm mt-1">Broadcast important platform updates, alerts, and maintenance info to users.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          
          {/* Broadcaster Form */}
          <div className="panel lg:col-span-2 bg-surface border border-border/60 rounded-2xl p-6 h-max lg:sticky lg:top-24">
             <div className="flex items-center gap-2 mb-6">
                <Send className="w-5 h-5 text-text" />
                <h2 className="font-syne font-bold text-xl text-text">Compose Broadcast</h2>
             </div>
             
             <form onSubmit={handleSend} className="space-y-5">
                <div>
                   <label className="text-xs font-mono font-bold uppercase tracking-wider text-muted mb-2 block">1. Target Audience</label>
                   <div className="grid grid-cols-3 gap-2">
                      <button type="button" onClick={() => setTarget('all')} className={`py-3 flex flex-col items-center gap-1.5 rounded-xl border text-xs font-bold transition-all ${target === 'all' ? 'bg-primary/10 text-primary border-primary/30' : 'bg-card text-muted border-border/50 hover:border-primary/50'}`}>
                         <Users className="w-4 h-4" /> All Users
                      </button>
                      <button type="button" onClick={() => setTarget('builders')} className={`py-3 flex flex-col items-center gap-1.5 rounded-xl border text-xs font-bold transition-all ${target === 'builders' ? 'bg-primary/10 text-primary border-primary/30' : 'bg-card text-muted border-border/50 hover:border-primary/50'}`}>
                         <User className="w-4 h-4" /> Builders
                      </button>
                      <button type="button" onClick={() => setTarget('contractors')} className={`py-3 flex flex-col items-center gap-1.5 rounded-xl border text-xs font-bold transition-all ${target === 'contractors' ? 'bg-primary/10 text-primary border-primary/30' : 'bg-card text-muted border-border/50 hover:border-primary/50'}`}>
                         <HardHat className="w-4 h-4" /> Contractors
                      </button>
                   </div>
                </div>

                <div>
                   <label className="text-xs font-mono font-bold uppercase tracking-wider text-muted mb-2 block">2. Notice Type</label>
                   <div className="flex gap-2">
                       <button type="button" onClick={() => setType('info')} className={`flex-1 py-2 flex justify-center items-center gap-2 rounded-lg border text-xs font-bold transition-all ${type === 'info' ? 'bg-blue-500/10 text-blue-500 border-blue-500/30' : 'bg-card text-muted border-border/50'}`}>
                          <Info className="w-3.5 h-3.5" /> Info
                       </button>
                       <button type="button" onClick={() => setType('success')} className={`flex-1 py-2 flex justify-center items-center gap-2 rounded-lg border text-xs font-bold transition-all ${type === 'success' ? 'bg-green/10 text-green border-green/30' : 'bg-card text-muted border-border/50'}`}>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Success
                       </button>
                       <button type="button" onClick={() => setType('alert')} className={`flex-1 py-2 flex justify-center items-center gap-2 rounded-lg border text-xs font-bold transition-all ${type === 'alert' ? 'bg-red/10 text-red border-red/30' : 'bg-card text-muted border-border/50'}`}>
                          <AlertCircle className="w-3.5 h-3.5" /> Alert
                       </button>
                   </div>
                </div>

                <div>
                   <label className="text-xs font-mono font-bold uppercase tracking-wider text-muted mb-2 block">3. Content</label>
                   <div className="space-y-3">
                      <input 
                         type="text"
                         value={title}
                         onChange={(e) => setTitle(e.target.value.slice(0, TITLE_MAX_LENGTH))}
                         placeholder="Notice Title" 
                         className="w-full bg-card border border-border/50 rounded-xl px-4 py-2.5 text-sm text-text font-bold focus:outline-none focus:border-primary/50 transition-colors placeholder:text-muted/50" 
                      />
                       <p className="-mt-1 text-right text-xs text-muted">{title.length}/{TITLE_MAX_LENGTH}</p>
                      <textarea 
                        value={message}
                        onChange={(e) => setMessage(e.target.value.slice(0, MESSAGE_MAX_LENGTH))}
                        placeholder="Write your broadcast message here. It will trigger in-app notifications and emails (if configured)."
                        rows={5}
                        className="w-full bg-card border border-border/50 rounded-xl px-4 py-3 text-sm text-text focus:outline-none focus:border-primary/50 transition-colors resize-none placeholder:text-muted/50 leading-relaxed"
                      />
                       <p className="-mt-1 text-right text-xs text-muted">{message.length}/{MESSAGE_MAX_LENGTH}</p>
                   </div>
                </div>

                <div className="pt-2 border-t border-border/50">
                   <button 
                     type="submit" 
                     disabled={sending}
                     className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-primary text-bg font-bold text-sm hover:bg-primary/90 transition-all shadow-[0_4px_14px_rgba(245,166,35,0.2)] disabled:opacity-50"
                   >
                      <Send className="w-4 h-4" /> {sending ? 'Broadcasting...' : 'Send Broadcast Now'}
                   </button>
                   <p className="text-[10px] text-center text-muted mt-3 uppercase tracking-wider font-mono">
                     Action is irreversible
                   </p>
                </div>
             </form>
          </div>

          {/* Past Broadcasts Log */}
          <div className="panel lg:col-span-3 space-y-4">
             <h2 className="font-syne font-bold text-xl text-text mb-4">Broadcast History</h2>
             
             {loading ? (
                 <div className="flex justify-center py-12"><div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin"/></div>
             ) : logs.length === 0 ? (
                 <div className="bg-surface border border-border/60 rounded-2xl p-12 text-center">
                    <Bell className="w-10 h-10 text-border mx-auto mb-3" />
                    <p className="text-muted text-sm font-medium">No previous broadcasts found.</p>
                 </div>
             ) : (
                <div className="space-y-4">
                   {logs.map((log) => (
                      <div key={log.id} className="bg-surface border border-border/60 rounded-2xl p-5 hover:border-primary/30 transition-colors relative overflow-hidden group">
                         <div className={`absolute top-0 left-0 w-1 h-full ${log.type === 'alert' ? 'bg-red' : log.type === 'success' ? 'bg-green' : 'bg-blue-500'}`} />
                         
                         <div className="flex justify-between items-start mb-2">
                             <div className="flex items-center gap-2">
                               {log.type === 'alert' && <AlertCircle className="w-4 h-4 text-red" />}
                               {log.type === 'success' && <CheckCircle2 className="w-4 h-4 text-green" />}
                               {log.type === 'info' && <Info className="w-4 h-4 text-blue-500" />}
                               <h3 className="safe-text font-syne font-bold text-text text-lg">{log.title}</h3>
                             </div>
                             <span className="text-[10px] uppercase font-mono tracking-widest text-muted whitespace-nowrap bg-card px-2 py-1 rounded border border-border/50">
                               Target: {log.target_audience}
                             </span>
                         </div>
                         
                         <LongText text={log.message} collapsedChars={260} className="text-sm text-text/80 leading-relaxed mb-4" />
                         
                         <div className="flex items-center justify-between mt-4 pt-4 border-t border-border/50 text-xs font-mono text-muted">
                            <span className="flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> Sent by {log.sent_by_name}</span>
                            <span>{new Date(log.sent_at).toLocaleString('en-IN', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                         </div>
                      </div>
                   ))}
                </div>
             )}
          </div>
          
        </div>
      </div>
    </AdminGuard>
  )
}
