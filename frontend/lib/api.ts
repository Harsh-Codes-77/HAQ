const normalizeBase = (raw: string) => raw.trim().replace(/\/$/, '')

export const resolveApiBase = () => {
  const configuredBase = normalizeBase(process.env.NEXT_PUBLIC_API_URL || '')
  if (configuredBase) {
    return configuredBase.endsWith('/api') ? configuredBase : `${configuredBase}/api`
  }

  if (typeof window !== 'undefined') {
    return `${normalizeBase(window.location.origin)}/api`
  }

  return '/api'
}
