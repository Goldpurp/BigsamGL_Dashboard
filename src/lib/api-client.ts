import { createUuid } from './uuid'
import { announceBusinessDataChange, isBusinessMutation } from './quiet-data-sync'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

export function apiUrl(path: string) {
  if (!path.startsWith('/')) throw new Error('API paths must start with /.')
  return `${apiBaseUrl}${path}`
}

export interface ProblemDetails {
  type?: string
  title: string
  status: number
  detail?: string
  errors?: Record<string, string[]>
  traceId?: string
  code?: string
  [key: string]: unknown
}

export class ApiProblem extends Error {
  constructor(public problem: ProblemDetails) {
    super(problem.detail ?? problem.title)
    this.name = 'ApiProblem'
  }
}

export function userFacingError(error: unknown): string {
  if (error instanceof ApiProblem) {
    const validation = Object.values(error.problem.errors ?? {}).flat().find(Boolean)
    return validation ?? error.problem.detail ?? error.problem.title
  }
  if (error instanceof DOMException && error.name === 'AbortError')
    return 'The server took too long to respond. Check your connection and try again.'
  if (error instanceof TypeError && /fetch|network|load/i.test(error.message))
    return 'The server could not be reached. Check the connection, then try again.'
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return 'Something went wrong while completing this action. Please try again.'
}

class ApiClient {
  private accessToken: string | null = null
  private activeBranch = ''
  private refreshing: Promise<boolean> | null = null
  private readonly baseUrl = apiBaseUrl
  private readonly appEnvironment =
    import.meta.env.VITE_APP_ENV === 'production' ? 'production' : 'local'
  private readonly timeoutMs = 20_000

  private getDeviceId() {
    const key = 'bigsam_device_id'
    const existing = window.localStorage.getItem(key)
    if (existing) return existing
    const created = createUuid()
    window.localStorage.setItem(key, created)
    return created
  }

  setAccessToken(token: string | null) {
    this.accessToken = token
  }

  setActiveBranch(branch?: string | null) {
    const selected = branch?.trim() ?? ''
    if (selected.toLowerCase() === 'all') {
      throw new Error('Combined hub access is disabled. Select one hub before loading data.')
    }
    this.activeBranch = selected
  }

  private async refreshSession() {
    if (this.refreshing) return this.refreshing
    this.refreshing = fetch(`${this.baseUrl}/api/auth/refresh`, {
      method: 'POST',
      body: JSON.stringify({}),
      credentials: 'include',
      cache: 'no-store',
      referrerPolicy: 'strict-origin-when-cross-origin',
      headers: { Accept: 'application/json', 'Content-Type':'application/json', 'X-Requested-With': 'BigsamGL-Dashboard', 'X-BiGSAM-App-Environment': this.appEnvironment, ...(this.activeBranch ? { 'X-Active-Branch':this.activeBranch } : {}), 'X-Correlation-ID': createUuid(), 'X-Device-ID':this.getDeviceId() },
    })
      .then(async (response) => {
        if (!response.ok) return false
        const payload = (await response.json()) as { accessToken?: string }
        this.accessToken = payload.accessToken ?? null
        return Boolean(this.accessToken)
      })
      .finally(() => {
        this.refreshing = null
      })
    return this.refreshing
  }

  async response(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
    if (!path.startsWith('/')) throw new Error('API paths must start with /.')
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), this.timeoutMs)
    let response: Response
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        credentials: 'include',
        cache: 'no-store',
        referrerPolicy: 'strict-origin-when-cross-origin',
        signal: init.signal ?? controller.signal,
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'BigsamGL-Dashboard',
          'X-BiGSAM-App-Environment': this.appEnvironment,
          ...(this.activeBranch ? { 'X-Active-Branch':this.activeBranch } : {}),
          'X-Correlation-ID': createUuid(),
          'X-Device-ID': this.getDeviceId(),
          ...(init.body && !(init.body instanceof FormData)
            ? { 'Content-Type': 'application/json' }
            : {}),
          ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
          ...init.headers,
        },
      })
    } finally {
      window.clearTimeout(timer)
    }

    const isAuthEndpoint = path.startsWith('/api/auth/')
    if (response.status === 401 && retry && !isAuthEndpoint && (await this.refreshSession())) {
      return this.response(path, init, false)
    }

    if (!response.ok) {
      let problem: ProblemDetails
      try {
        problem = (await response.json()) as ProblemDetails
      } catch {
        problem = { title: response.statusText || 'Request failed', status: response.status }
      }
      throw new ApiProblem(problem)
    }

    if (isBusinessMutation(init.method, path)) {
      const requestHeaders = new Headers(init.headers)
      announceBusinessDataChange(requestHeaders.get('X-Active-Branch') ?? this.activeBranch)
    }

    return response
  }

  async request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
    const response = await this.response(path, init, retry)
    if (response.status === 204) return undefined as T
    return response.json() as Promise<T>
  }

  async download(path: string, fallbackFileName: string): Promise<void> {
    const response = await this.response(path, { headers:{ Accept:'application/octet-stream' } })
    const blob = await response.blob()
    const disposition = response.headers.get('Content-Disposition') ?? ''
    const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
    const plain = disposition.match(/filename=\"?([^\";]+)\"?/i)?.[1]
    const fileName = encoded ? decodeURIComponent(encoded) : plain ?? fallbackFileName
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
  }
}

export const apiClient = new ApiClient()
