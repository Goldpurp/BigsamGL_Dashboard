import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Laptop, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { apiClient } from '../lib/api-client'
import { Avatar, StatusPill } from './ui'

interface ActiveUserItem {
  userId: string
  fullName: string
  role: string
  employeeNumber: string
  branchCode: string
  activeDevices: number
  lastSeenAt: string
}

interface ActiveUsersResponse {
  observedAt: string
  activeWindowSeconds: number
  totalUsers: number
  items: ActiveUserItem[]
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
}

function usePresenceHeartbeat(enabled: boolean, scopeKey: string) {
  useEffect(() => {
    if (!enabled) return
    let stopped = false
    const ping = () => {
      if (stopped || document.visibilityState !== 'visible') return
      void apiClient.request<void>('/api/auth/presence', { method:'POST', body:'{}' }).catch(() => undefined)
    }
    const onVisible = () => { if (document.visibilityState === 'visible') ping() }
    ping()
    const timer = window.setInterval(ping, 60_000)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', ping)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', ping)
    }
  }, [enabled, scopeKey])
}

export function ActiveUsersWatch() {
  const { user, hasPermission } = useAuth()
  const { branch } = useApp()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const canView = hasPermission('audit:view')
  usePresenceHeartbeat(Boolean(user), branch)
  const query = useQuery({
    queryKey:['active-users', branch],
    queryFn:() => apiClient.request<ActiveUsersResponse>('/api/auth/active-users'),
    enabled:canView,
    staleTime:30_000,
    refetchInterval:60_000,
    refetchIntervalInBackground:false,
  })

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  if (!canView) return null
  const count = query.data?.totalUsers
  return <div className="active-users-watch" ref={rootRef}>
    <button type="button" className="active-users-trigger" aria-expanded={open} aria-controls="active-users-panel" onClick={() => setOpen((value) => !value)}>
      <span className="active-users-icon"><Users size={15}/><i aria-hidden="true"/></span>
      <span className="active-users-copy"><small>Active users</small><strong>{typeof count === 'number' ? count : '—'}</strong></span>
      <ChevronDown size={13}/>
    </button>
    {open && <div className="active-users-popover" id="active-users-panel" role="region" aria-label="Currently active staff accounts">
      <div className="active-users-head"><div><strong>Currently active</strong><span>Unique accounts in this hub</span></div><StatusPill tone="green">{count ?? 0} online</StatusPill></div>
      {query.isError ? <p className="active-users-state">Presence could not be refreshed. It will retry quietly.</p>
        : query.isLoading ? <p className="active-users-state">Checking live staff sessions…</p>
        : query.data?.items.length ? <div className="active-users-list">{query.data.items.map((item, index) => <div className="active-user-row" key={item.userId}>
          <Avatar initials={initials(item.fullName)} size="sm" tone={index % 2 ? 'blue' : 'green'} label={`${item.fullName} avatar`}/>
          <div><strong>{item.fullName}</strong><span>{item.role}</span></div>
          <span className="active-user-device"><Laptop size={12}/>{item.activeDevices}</span>
        </div>)}</div>
        : <p className="active-users-state">No staff account has reported a live session in this hub.</p>}
      <p className="active-users-foot">Accounts expire from this view after five minutes without a live heartbeat. Device totals remain separate.</p>
    </div>}
  </div>
}
