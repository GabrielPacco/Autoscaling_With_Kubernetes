const API_BASE = import.meta.env.VITE_API_BASE || '/api'

interface RequestOptions extends RequestInit {
  requireAuth?: boolean
}

async function request<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { requireAuth = false, ...fetchOptions } = options

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...fetchOptions.headers,
  }

  if (requireAuth) {
    const token = localStorage.getItem('token')
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...fetchOptions,
    headers,
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }))
    throw new Error(error.detail || `HTTP ${response.status}`)
  }

  return response.json()
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    request<{ access_token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (email: string, password: string) =>
    request<{ id: number; email: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  // Media
  getMedia: (page = 1, size = 20, query?: string) =>
    request<{ items: any[]; total: number }>(
      `/media?page=${page}&size=${size}${query ? `&q=${query}` : ''}`,
      { requireAuth: true }
    ),

  createMedia: (data: { filename: string; size: number; mime: string }) =>
    request('/media', {
      method: 'POST',
      body: JSON.stringify(data),
      requireAuth: true,
    }),

  // Jobs
  getJobs: (page = 1, size = 20) =>
    request<{ items: any[]; total: number }>(
      `/jobs?page=${page}&size=${size}`,
      { requireAuth: true }
    ),

  createJob: (data: { media_id: number; type: string; params?: string }) =>
    request('/jobs', {
      method: 'POST',
      body: JSON.stringify(data),
      requireAuth: true,
    }),
}
