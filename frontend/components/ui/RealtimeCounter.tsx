'use client'

import { useState, useEffect } from 'react'

interface RealtimeCounterProps {
  initialValue: number
  value: number
  prefix?: string
  suffix?: string
}

export function RealtimeCounter({ initialValue = 0, value, prefix = '', suffix = '' }: RealtimeCounterProps) {
  const [displayValue, setDisplayValue] = useState(initialValue)
  const [isPulsing, setIsPulsing] = useState(false)

  // Sync initial on mount
  useEffect(() => {
    setDisplayValue(initialValue)
  }, [initialValue])

  // Trigger pulse effect when value changes
  useEffect(() => {
    if (value !== displayValue && value !== undefined) {
      setDisplayValue(value)
      setIsPulsing(true)
      const timer = setTimeout(() => setIsPulsing(false), 1000)
      return () => clearTimeout(timer)
    }
  }, [value, displayValue])

  return (
    <span className={`transition-all duration-300 inline-block ${isPulsing ? 'text-primary scale-[1.05] drop-shadow-[0_0_8px_rgba(245,166,35,0.5)]' : ''}`}>
      {prefix}{displayValue.toLocaleString('en-IN')}{suffix}
    </span>
  )
}
