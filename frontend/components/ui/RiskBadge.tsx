export type RiskLevel = 'high' | 'medium' | 'low'

interface RiskBadgeProps {
  level: RiskLevel
}

export function RiskBadge({ level }: RiskBadgeProps) {
  const config = {
    high: { bg: 'bg-red/10', text: 'text-red', dot: 'bg-red', label: 'HIGH RISK' },
    medium: { bg: 'bg-amber-500/10', text: 'text-primary', dot: 'bg-primary', label: 'MEDIUM RISK' },
    low: { bg: 'bg-green/10', text: 'text-green', dot: 'bg-green', label: 'LOW RISK' },
  }
  
  const c = config[level] || config.low
  
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold font-mono tracking-wider ${c.bg} ${c.text} border border-current/20`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot} ${level === 'high' ? 'animate-pulse' : ''}`} />
      {c.label}
    </span>
  )
}
