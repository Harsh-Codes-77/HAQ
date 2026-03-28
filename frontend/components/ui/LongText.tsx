'use client'

import { useMemo, useState } from 'react'

type LongTextProps = {
  text?: string | null
  emptyText?: string
  className?: string
  collapsedChars?: number
  initiallyExpanded?: boolean
  showToggle?: boolean
}

export default function LongText({
  text,
  emptyText = 'Not provided',
  className = '',
  collapsedChars = 260,
  initiallyExpanded = false,
  showToggle = true,
}: LongTextProps) {
  const [expanded, setExpanded] = useState(initiallyExpanded)

  const normalized = useMemo(() => String(text || '').trim(), [text])

  if (!normalized) {
    return <p className={`safe-text ${className}`}>{emptyText}</p>
  }

  const canCollapse = showToggle && normalized.length > collapsedChars
  const displayValue = canCollapse && !expanded
    ? `${normalized.slice(0, collapsedChars)}...`
    : normalized

  return (
    <div>
      <p className={`safe-text whitespace-pre-wrap ${className}`}>{displayValue}</p>
      {canCollapse && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-2 text-xs font-semibold text-primary"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  )
}