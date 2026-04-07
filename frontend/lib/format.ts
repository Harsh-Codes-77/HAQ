// Abbreviate large numbers for display
export function abbreviateAmount(amount: number): string {
  const value = Number(amount || 0)
  if (!Number.isFinite(value)) return '₹0'

  const sign = value < 0 ? '-' : ''
  const absolute = Math.abs(value)
  const compact = (num: number) => Number(num.toFixed(1)).toString()

  if (absolute >= 10000000) return `₹${sign}${compact(absolute / 10000000)}Cr`
  if (absolute >= 100000) return `₹${sign}${compact(absolute / 100000)}L`
  if (absolute >= 1000) return `₹${sign}${compact(absolute / 1000)}k`
  return `₹${sign}${Math.round(absolute)}`
}

// Generate avatar background color from name
export function getAvatarColor(name: string): string {
  const colors = [
    '#16a34a', '#2563eb', '#7c3aed', '#db2777',
    '#ea580c', '#0891b2', '#65a30d', '#dc2626',
  ]
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return colors[Math.abs(hash) % colors.length]
}

// Get initials from full name
export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase()
}
