import axios from 'axios'
import { resolveApiBase, resolveApiCandidates } from './api'

const api = axios.create({
  baseURL: resolveApiBase(),
})

const normalizeApiPath = (url?: string) => {
  if (!url) return url
  if (!url.startsWith('/api/')) return url
  return url.slice(4)
}

api.interceptors.request.use((config) => {
  const next = { ...config }
  if (typeof next.url === 'string') {
    next.url = normalizeApiPath(next.url)
  }
  return next
})

const shouldRetryWithFallback = (error: any) => {
  const original = error?.config as any
  if (!original || original.__haqFallbackAttempted) return false

  const method = String(original.method || 'get').toLowerCase()
  if (method !== 'get') return false

  const status = error?.response?.status
  if (typeof status === 'number' && ![401, 404, 500, 502, 503, 504].includes(status)) return false

  return resolveApiCandidates().length > 1
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (!shouldRetryWithFallback(error)) {
      return Promise.reject(error)
    }

    const original = error.config as any
    const triedBase = original.baseURL || api.defaults.baseURL
    const apiBaseCandidates = resolveApiCandidates()
    const fallbackBases = apiBaseCandidates.filter((candidate) => candidate !== triedBase)

    for (const fallbackBase of fallbackBases) {
      try {
        const response = await api.request({
          ...original,
          baseURL: fallbackBase,
          __haqFallbackAttempted: true,
        })

        api.defaults.baseURL = fallbackBase
        return response
      } catch {
        // try next candidate
      }
    }

    return Promise.reject(error)
  },
)

export const authHeaders = (clerkUserId?: string | null) =>
  clerkUserId ? { Authorization: `Bearer ${clerkUserId}` } : {}

export default api
