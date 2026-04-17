const normalizeBase = (raw: string) => raw.trim().replace(/\/$/, '')

const withApiSuffix = (raw: string) => {
  const normalized = normalizeBase(raw)
  if (!normalized) return ''
  return normalized.endsWith('/api') ? normalized : `${normalized}/api`
}

const localApiCandidates = () => {
  if (typeof window === 'undefined') return []

  const { protocol, hostname } = window.location
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1'
  if (!isLocal) return []

  return [
    `${protocol}//localhost:5001/api`,
    `${protocol}//127.0.0.1:5001/api`,
    `${protocol}//localhost:5000/api`,
    `${protocol}//127.0.0.1:5000/api`,
  ]
}

export const resolveApiCandidates = () => {
  const candidates = [
    withApiSuffix(process.env.NEXT_PUBLIC_API_URL || ''),
    typeof window !== 'undefined' ? withApiSuffix(window.location.origin) : '',
    ...localApiCandidates(),
    '/api',
  ]

  const seen = new Set<string>()
  return candidates.filter((candidate) => {
    const normalized = normalizeBase(candidate)
    if (!normalized || seen.has(normalized)) return false
    seen.add(normalized)
    return true
  })
}

export const resolveApiBase = () => resolveApiCandidates()[0] || '/api'
