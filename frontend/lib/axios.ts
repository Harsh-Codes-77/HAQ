import axios from 'axios'
import { resolveApiBase } from './api'

const api = axios.create({
  baseURL: resolveApiBase(),
})

export const authHeaders = (clerkUserId?: string | null) =>
  clerkUserId ? { Authorization: `Bearer ${clerkUserId}` } : {}

export default api
