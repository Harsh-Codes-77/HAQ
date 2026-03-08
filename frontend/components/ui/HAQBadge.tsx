export default function HAQBadge({ status }: { status: string }) {
  let colorClass = 'bg-surface text-muted border-border/50'

  switch (status.toLowerCase()) {
    case 'funded':
      colorClass = 'bg-primary/10 text-primary border-primary/20'
      break
    case 'in_progress':
      colorClass = 'bg-blue-500/10 text-blue-400 border-blue-500/20'
      break
    case 'completed':
      colorClass = 'bg-green/10 text-green border-green/20'
      break
    case 'disputed':
      colorClass = 'bg-red/10 text-red border-red/20'
      break
    case 'pending':
      colorClass = 'bg-surface text-muted border-border/50'
      break
  }

  const formatStatus = (s: string) => s.replace('_', ' ').toUpperCase()

  return (
    <span className={`px-2.5 py-1 text-[10px] font-bold tracking-widest rounded-full border ${colorClass} uppercase`}>
      {formatStatus(status)}
    </span>
  )
}
