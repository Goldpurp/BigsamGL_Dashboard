export const QUIET_DATA_REFRESH_INTERVAL_MS = 30_000
export const BUSINESS_DATA_CHANGED_EVENT = 'bigsam:business-data-changed'

export interface BusinessDataChange {
  branch: string
  changedAt: number
}

const nonBusinessPrefixes = [
  '/api/auth/',
  '/api/locations/',
  '/health/',
]

let channel: BroadcastChannel | null | undefined

function dataChannel() {
  if (channel !== undefined) return channel
  channel = typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel('bigsam-business-data-v1')
  return channel
}

export function isBusinessMutation(method: string | undefined, path: string) {
  const verb = (method ?? 'GET').toUpperCase()
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(verb)) return false
  return !nonBusinessPrefixes.some((prefix) => path.startsWith(prefix))
}

export function announceBusinessDataChange(branch?: string | null) {
  if (typeof window === 'undefined') return
  const detail: BusinessDataChange = {
    branch: branch?.trim().toLowerCase() || 'global',
    changedAt: Date.now(),
  }
  window.dispatchEvent(new CustomEvent<BusinessDataChange>(BUSINESS_DATA_CHANGED_EVENT, { detail }))
  dataChannel()?.postMessage(detail)
}

export function subscribeToBusinessDataChanges(listener: (change: BusinessDataChange) => void) {
  if (typeof window === 'undefined') return () => undefined
  const onLocalChange = (event: Event) => {
    listener((event as CustomEvent<BusinessDataChange>).detail)
  }
  const activeChannel = dataChannel()
  const onChannelChange = (event: MessageEvent<BusinessDataChange>) => listener(event.data)
  window.addEventListener(BUSINESS_DATA_CHANGED_EVENT, onLocalChange)
  activeChannel?.addEventListener('message', onChannelChange)
  return () => {
    window.removeEventListener(BUSINESS_DATA_CHANGED_EVENT, onLocalChange)
    activeChannel?.removeEventListener('message', onChannelChange)
  }
}
