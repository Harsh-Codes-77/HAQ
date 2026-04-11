'use client'

import { useMemo, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import { Loader2, PencilLine, Trash2, Trophy } from 'lucide-react'
import toast from 'react-hot-toast'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount } from '@/lib/format'

type BidStatus = 'active' | 'accepted' | 'rejected' | 'withdrawn' | 'expired'

export type CurrentBid = {
  id: string
  bid_amount: number
  status: BidStatus
  discount_percentage?: number | null
  proposed_duration_days: number
  created_at: string
  cover_message?: string | null
  rank_position?: number | null
  total_ranked?: number | null
}

type MyCurrentBidCardProps = {
  bid: CurrentBid
  projectBudget: number
  totalBids: number
  lowestBid?: number | null
  onChangedAction: () => void
}

const formatCurrency = (value: number) => abbreviateAmount(Number(value || 0))

const relativeTime = (isoDate: string) => {
  const date = new Date(isoDate)
  if (!Number.isFinite(date.getTime())) return 'Unknown'

  const diffMs = Date.now() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays <= 0) return 'Today'
  if (diffDays === 1) return '1 day ago'
  if (diffDays < 30) return `${diffDays} days ago`

  const months = Math.floor(diffDays / 30)
  return months === 1 ? '1 month ago' : `${months} months ago`
}

export default function MyCurrentBidCard({
  bid,
  projectBudget,
  totalBids,
  lowestBid,
  onChangedAction,
}: MyCurrentBidCardProps) {
  const { user } = useUser()
  const [editingMessage, setEditingMessage] = useState(false)
  const [message, setMessage] = useState(bid.cover_message || '')
  const [saving, setSaving] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)

  const savingsPercent = useMemo(() => {
    const budget = Number(projectBudget || 0)
    if (budget <= 0) return 0
    return ((budget - Number(bid.bid_amount || 0)) / budget) * 100
  }, [bid.bid_amount, projectBudget])

  const rankPosition = bid.rank_position || null
  const totalRanked = bid.total_ranked || (totalBids > 0 ? totalBids : null)

  const statusLabel =
    bid.status === 'accepted'
      ? 'Won'
      : bid.status === 'rejected'
        ? 'Not Selected'
        : bid.status === 'withdrawn'
          ? 'Withdrawn'
          : bid.status === 'expired'
            ? 'Expired'
            : 'Active'

  const statusClass =
    bid.status === 'accepted'
      ? 'border-[rgba(34,197,94,0.5)] bg-[rgba(34,197,94,0.14)] text-[#22C55E]'
      : bid.status === 'active'
        ? 'border-primary/40 bg-primary/10 text-primary'
        : 'border-border/80 bg-bg text-muted'

  const handleSaveMessage = async () => {
    if (!user?.id) return
    if (message.trim().length < 100) {
      toast.error('Cover message must be at least 100 characters')
      return
    }

    setSaving(true)
    try {
      await api.put(
        `/api/bids/${bid.id}/update`,
        { cover_message: message.trim() },
        { headers: authHeaders(user.id) },
      )
      setEditingMessage(false)
      onChangedAction()
      toast.success('Bid message updated')
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to update bid message')
    } finally {
      setSaving(false)
    }
  }

  const handleWithdraw = async () => {
    if (!user?.id || withdrawing) return

    const confirmed = window.confirm('Withdrawing this bid is permanent. You cannot re-bid after withdrawing. Continue?')
    if (!confirmed) return

    setWithdrawing(true)
    try {
      await api.put(`/api/bids/${bid.id}/withdraw`, {}, { headers: authHeaders(user.id) })
      onChangedAction()
      toast.success('Bid withdrawn')
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to withdraw bid')
    } finally {
      setWithdrawing(false)
    }
  }

  return (
    <div className="rounded-2xl border border-border/70 bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-syne text-xl font-bold text-text">Your Current Bid</h3>
        <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClass}`}>{statusLabel}</span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 text-sm text-muted">
        <p>Bid Amount: <span className="font-semibold text-primary">{formatCurrency(Number(bid.bid_amount || 0))}</span></p>
        <p>
          vs Budget:{' '}
          <span className={savingsPercent >= 0 ? 'font-semibold text-[#22C55E]' : 'font-semibold text-[#F97316]'}>
            {Math.abs(savingsPercent).toFixed(1)}% {savingsPercent >= 0 ? 'below' : 'above'}
          </span>
        </p>
        <p>Timeline: <span className="font-semibold text-text">{bid.proposed_duration_days} days</span></p>
        <p>Submitted: <span className="font-semibold text-text">{relativeTime(bid.created_at)}</span></p>
      </div>

      <div className="mt-4 rounded-xl border border-border/70 bg-bg p-3 text-sm">
        <p className="font-semibold text-text">Your Position</p>
        {rankPosition && totalRanked ? (
          <>
            <p className="mt-1 text-muted">#{rankPosition} of {totalRanked} bids</p>
            <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
              {Array.from({ length: Math.min(totalRanked, 8) }).map((_, index) => {
                const rank = index + 1
                const isYou = rank === rankPosition
                return (
                  <span
                    key={rank}
                    className={`rounded-md border px-2 py-1 ${isYou ? 'border-amber-400/60 bg-amber-400/15 text-amber-200' : 'border-border/70 bg-card text-muted'}`}
                  >
                    {isYou ? `You #${rank}` : `#${rank}`}
                  </span>
                )
              })}
            </div>
          </>
        ) : (
          <p className="mt-1 text-muted">Ranking will update as bids are compared.</p>
        )}

        <p className="mt-2 text-xs text-muted">
          Lowest bid: {lowestBid ? formatCurrency(Number(lowestBid)) : 'No bids yet'}
          {lowestBid && Number(lowestBid) === Number(bid.bid_amount) ? ' • You are lowest' : ''}
        </p>
      </div>

      {editingMessage ? (
        <div className="mt-4 rounded-xl border border-border/70 bg-bg p-3">
          <label className="text-xs uppercase tracking-[0.14em] text-muted">Update Message</label>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={5}
            className="mt-2 w-full rounded-lg border border-border/70 bg-card px-3 py-2 text-sm text-text outline-none focus:border-primary/50"
          />
          <p className={`mt-2 text-xs ${message.trim().length < 100 ? 'text-[#EF4444]' : 'text-muted'}`}>{message.trim().length}/100 minimum</p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveMessage}
              disabled={saving}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PencilLine className="h-3.5 w-3.5" />}
              Save Message
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingMessage(false)
                setMessage(bid.cover_message || '')
              }}
              className="rounded-xl border border-border/80 px-3 py-2 text-xs font-semibold text-muted hover:text-text"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
        {bid.status === 'active' ? (
          <>
            <button
              type="button"
              onClick={() => setEditingMessage((open) => !open)}
              className="rounded-xl border border-border/80 px-3 py-2 text-xs font-semibold text-muted hover:text-text"
            >
              Update Message
            </button>
            <button
              type="button"
              onClick={handleWithdraw}
              disabled={withdrawing}
              className="inline-flex items-center gap-1 rounded-xl border border-red/40 px-3 py-2 text-xs font-semibold text-red hover:bg-red/10 disabled:opacity-60"
            >
              {withdrawing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              Withdraw Bid
            </button>
          </>
        ) : null}

        {bid.status === 'accepted' ? (
          <span className="inline-flex items-center gap-1 rounded-xl border border-[rgba(34,197,94,0.5)] bg-[rgba(34,197,94,0.12)] px-3 py-2 text-xs font-semibold text-[#22C55E]">
            <Trophy className="h-3.5 w-3.5" /> You won this bid
          </span>
        ) : null}
      </div>
    </div>
  )
}
