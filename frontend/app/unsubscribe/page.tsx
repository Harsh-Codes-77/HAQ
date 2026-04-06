'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react'

const USE_DUMMY_DATA = process.env.NEXT_PUBLIC_FORCE_DUMMY_DATA !== 'false'

function UnsubscribeContent() {
  const searchParams = useSearchParams()
  const email = searchParams.get('email')
  
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(email ? 'loading' : 'error')

  useEffect(() => {
    if (!email) {
      return
    }

    const unSubscribe = async () => {
      try {
        if (USE_DUMMY_DATA) {
          setStatus('success')
          return
        }

        const apiUrl = process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')
        const response = await fetch(`${apiUrl}/api/users/unsubscribe?email=${encodeURIComponent(email)}`)
        
        if (response.ok) {
          setStatus('success')
        } else {
          setStatus('error')
        }
      } catch {
        setStatus('error')
      }
    }

    unSubscribe()
  }, [email])

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      {status === 'loading' && (
        <div className="flex flex-col items-center gap-4 animate-in fade-in zoom-in duration-500">
          <Loader2 className="w-12 h-12 text-primary animate-spin" />
          <h1 className="font-syne font-bold text-2xl text-text">Processing Request...</h1>
          <p className="text-muted">Please wait while we update your email preferences.</p>
        </div>
      )}

      {status === 'success' && (
        <div className="flex flex-col items-center gap-4 animate-in fade-in zoom-in slide-in-from-bottom-4 duration-500">
          <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mb-4">
            <CheckCircle2 className="w-8 h-8 text-green-500" />
          </div>
          <h1 className="font-syne font-bold text-3xl md:text-4xl text-text">Unsubscribed Successfully</h1>
          <p className="text-muted max-w-md">
            You will no longer receive login alerts or marketing emails at <strong className="text-text">{email}</strong>. 
            You will still receive important security verification codes.
          </p>
          <Link href="/" className="mt-8 px-8 py-3 bg-surface border border-border/60 hover:border-primary/50 hover:bg-primary/5 text-text rounded-lg transition-all">
            Return to Homepage
          </Link>
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-center gap-4 animate-in fade-in zoom-in slide-in-from-bottom-4 duration-500">
          <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mb-4">
            <XCircle className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="font-syne font-bold text-3xl md:text-4xl text-text">Something went wrong</h1>
          <p className="text-muted max-w-md">
            We could not process your unsubscription request. The link might be invalid or missing the email parameter.
          </p>
          <Link href="/" className="mt-8 px-8 py-3 bg-surface border border-border/60 hover:border-primary/50 hover:bg-primary/5 text-text rounded-lg transition-all">
            Return to Homepage
          </Link>
        </div>
      )}
    </div>
  )
}

export default function UnsubscribePage() {
  return (
    <main className="min-h-screen relative flex items-center justify-center page-wrapper py-24">
      {/* Background blobs for aesthetic */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
      
      <div className="z-10 bg-surface/50 backdrop-blur-md border border-border/60 p-8 md:p-12 rounded-3xl shadow-xl w-full max-w-xl mx-4">
        <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="w-8 h-8 text-primary animate-spin" /></div>}>
          <UnsubscribeContent />
        </Suspense>
      </div>
    </main>
  )
}
