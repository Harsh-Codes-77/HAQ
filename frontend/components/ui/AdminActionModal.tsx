'use client'

import { useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import LongText from '@/components/ui/LongText'

interface AdminActionModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  description: string
  actionLabel?: string
  requireConfirmationText?: boolean // if true, user must type the text to confirm
  confirmationPhrase?: string
  loading?: boolean
  isDestructive?: boolean
}

export function AdminActionModal({
  isOpen, onClose, onConfirm, title, description, 
  actionLabel = 'Confirm', requireConfirmationText = false,
  confirmationPhrase = 'I confirm this action', loading = false, isDestructive = true
}: AdminActionModalProps) {
  const [inputText, setInputText] = useState('')

  if (!isOpen) return null

  const canConfirm = requireConfirmationText ? inputText === confirmationPhrase : true

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-surface border border-border/60 rounded-2xl w-full max-w-md shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isDestructive ? 'bg-red/10 text-red' : 'bg-primary/10 text-primary'}`}>
              <AlertTriangle className="w-5 h-5" />
            </div>
            <button onClick={onClose} className="text-muted hover:text-text transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          
          <h3 className="safe-text font-syne font-bold text-xl text-text mb-2">{title}</h3>
          <LongText text={description} collapsedChars={320} className="text-sm text-muted mb-6" />
          
          {requireConfirmationText && (
            <div className="mb-6">
              <label className="block text-xs text-muted font-mono uppercase tracking-wider mb-2">
                Type &quot;{confirmationPhrase}&quot; to confirm
              </label>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-card border border-border/50 text-text text-sm focus:outline-none focus:border-red/50 transition-colors"
                placeholder={confirmationPhrase}
              />
            </div>
          )}

          <div className="flex gap-3 justify-end">
            <button
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-muted hover:text-text bg-card border border-border/50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                onConfirm()
                if (!loading) setInputText('')
              }}
              disabled={!canConfirm || loading}
              className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                isDestructive 
                  ? 'bg-red text-white hover:bg-red/90 border border-transparent' 
                  : 'bg-primary text-black hover:bg-primary/90 border border-transparent'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {loading ? 'Processing...' : actionLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
