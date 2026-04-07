'use client'

import { useState } from 'react'
import { useUser, useClerk } from '@clerk/nextjs'
import { LogOut, Trash2, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'

export default function ContractorSettings() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <div className="page-content space-y-6 max-w-2xl">
      {/* Account Information */}
      <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
        <h3 className="font-semibold text-text">Account Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-muted mb-1">Full Name</p>
            <p className="text-sm text-text">{user?.firstName} {user?.lastName}</p>
          </div>
          <div>
            <p className="text-xs text-muted mb-1">Email</p>
            <p className="text-sm text-text">{user?.primaryEmailAddress?.emailAddress}</p>
          </div>
          <div>
            <p className="text-xs text-muted mb-1">Role</p>
            <span className="rounded-full bg-primary/15 border border-primary/30 px-2.5 py-1 text-xs font-semibold text-primary">Contractor</span>
          </div>
          <div>
            <p className="text-xs text-muted mb-1">Account Created</p>
            <p className="text-sm text-text">
              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Sign Out */}
      <div className="rounded-2xl border border-border/70 bg-card p-5">
        <h3 className="font-semibold text-text mb-1">Sign Out</h3>
        <p className="text-xs text-muted mb-4">You will be redirected to the sign-in page.</p>
        <button
          onClick={() => signOut({ redirectUrl: '/' })}
          className="flex items-center gap-2 rounded-xl border border-border/70 px-4 py-2.5 text-sm font-medium text-muted hover:text-text hover:border-border/80 transition-colors"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>

      {/* Danger Zone */}
      <div className="rounded-2xl border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.04)] p-5">
        <div className="flex items-center gap-2 mb-1">
          <AlertTriangle className="w-4 h-4 text-[#EF4444]" />
          <h3 className="font-semibold text-[#EF4444]">Danger Zone</h3>
        </div>
        <p className="text-xs text-muted mb-4">
          Deleting your account is permanent and cannot be undone. All your data, documents, and project history will be removed.
        </p>

        {!confirmDelete ? (
          <button
            onClick={() => setConfirmDelete(true)}
            className="flex items-center gap-2 rounded-xl border border-[rgba(239,68,68,0.35)] px-4 py-2.5 text-sm font-medium text-[#EF4444] hover:bg-[rgba(239,68,68,0.08)] transition-colors"
          >
            <Trash2 className="w-4 h-4" /> Delete Account
          </button>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-[#EF4444] font-semibold">Are you absolutely sure?</p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  toast('Account deletion is currently disabled. Please contact support.')
                  setConfirmDelete(false)
                }}
                className="rounded-xl bg-[#EF4444] px-4 py-2 text-sm font-semibold text-white"
              >
                Yes, Delete
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="rounded-xl border border-border/70 px-4 py-2 text-sm font-medium text-muted hover:text-text"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
