import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiProblem, apiClient } from '../lib/api-client'
import { branchIdFromText, type OperatingBranchId } from '../lib/branch-scope'
import type { UserRole } from '../types'
import type { BranchId } from '../types'

export type Permission =
  | 'overview:view' | 'sales:view' | 'sales:manage' | 'bookings:view' | 'operations:view' | 'operations:manage'
  | 'customers:view' | 'finance:view' | 'finance:approve' | 'accounting:view' | 'workforce:view' | 'workforce:manage'
  | 'purchases:view' | 'purchases:manage' | 'inventory:view' | 'inventory:manage' | 'contacts:view' | 'contacts:manage'
  | 'governance:view' | 'schedule:view' | 'schedule:manage' | 'integrations:view' | 'audit:view' | 'settings:view' | 'settings:manage' | 'data:manage' | 'reports:view'

export interface AuthUser {
  id: string
  fullName: string
  email: string
  role: UserRole
  branch: string
  employeeNumber: string
  emailVerified: boolean
  mustChangePassword: boolean
  apiPermissions: string[]
  branches: BranchId[]
}

interface ApiSession {
  accessToken: string
  accessTokenExpiresAt: string
  user: { id: string; fullName: string; email: string; role: UserRole | number; emailVerified: boolean; mustChangePassword: boolean }
}

interface ApiMe {
  user: ApiSession['user']
  branchMemberships: { branchId:string; name:string; isPrimary:boolean }[]
  activeBranch: string
  allBranches: boolean
  permissions: string[]
  employeeNumber: string
}

interface AuthContextValue {
  user: AuthUser | null
  ready: boolean
  login: (email: string, password: string) => Promise<AuthUser>
  logout: () => Promise<void>
  hasPermission: (permission: Permission) => boolean
  defaultPath: string
}

const roleOrder: UserRole[] = ['SuperAdmin', 'Administrator', 'OperationsManager', 'SalesManager', 'FinanceManager', 'Staff']

const permissionClaims: Record<Permission, string[]> = {
  'overview:view':['overview:read'],
  'sales:view':['sales:read'],
  'sales:manage':['quotation:manage','invoice:update','price:manage'],
  'bookings:view':['shipment:read'],
  'operations:view':['manifest:read','shipment:read','tracking:manage'],
  'operations:manage':['manifest:manage','tracking:manage','cargo-issue:manage'],
  'customers:view':['client:read'],
  'finance:view':['finance:read'],
  'finance:approve':['finance:post'],
  'accounting:view':['accounting:read'],
  'workforce:view':['staff:read'],
  'workforce:manage':['staff:manage'],
  'purchases:view':['purchase:manage'],
  'purchases:manage':['purchase:manage'],
  'inventory:view':['inventory:manage'],
  'inventory:manage':['inventory:manage'],
  'contacts:view':['client:read','supplier:manage','director:read'],
  'contacts:manage':['client:update','supplier:manage'],
  'governance:view':['director:read'],
  'schedule:view':['schedule:read'],
  'schedule:manage':['schedule:manage'],
  'integrations:view':['integration:manage'],
  'audit:view':['audit:read'],
  'settings:view':['admin:manage'],
  'settings:manage':['admin:manage'],
  'data:manage':['import:manage'],
  'reports:view':['report:read','report:financial','report:personal-data'],
}

const defaultPaths: Record<UserRole, string> = {
  SuperAdmin: '/overview', Administrator: '/admin', OperationsManager: '/operations/shipments',
  SalesManager: '/sales/invoices', FinanceManager: '/finance/transactions', Staff: '/overview',
}

const AuthContext = createContext<AuthContextValue | null>(null)

function normalizeApiMe(me: ApiMe): AuthUser {
  const role = typeof me.user.role === 'number' ? roleOrder[me.user.role] : me.user.role
  const canUseAllBranches = role === 'SuperAdmin' || me.allBranches
  const active = me.branchMemberships.find((item) => item.branchId === me.activeBranch)
    ?? me.branchMemberships.find((item) => item.isPrimary)
    ?? me.branchMemberships[0]
  return {
    id:me.user.id, fullName:me.user.fullName, email:me.user.email, role,
    branch:canUseAllBranches ? 'All branches' : (active?.name ?? me.activeBranch),
    employeeNumber:me.employeeNumber || 'Not assigned',
    emailVerified:me.user.emailVerified, mustChangePassword:me.user.mustChangePassword,
    apiPermissions:me.permissions,
    branches:[
      ...(canUseAllBranches ? ['all' as const] : []),
      ...me.branchMemberships.map((item) => branchIdFromText(item.branchId) ??
        branchIdFromText(item.name)).filter((item): item is OperatingBranchId =>
          item !== null),
    ],
  }
}

async function loadApiUser(session: ApiSession) {
  apiClient.setAccessToken(session.accessToken)
  // The assigned branch is part of /auth/me. Do not send a speculative
  // all-branches scope before that identity has been resolved.
  apiClient.setActiveBranch(null)
  return normalizeApiMe(await apiClient.request<ApiMe>('/api/auth/me'))
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false)
  const idleTimer = useRef<number | null>(null)

  const logout = useCallback(async () => {
    try { await apiClient.request<void>('/api/auth/logout', { method:'POST', body:'{}' }) } catch { /* Always clear the local session. */ }
    apiClient.setAccessToken(null)
    setUser(null)
  }, [])

  useEffect(() => {
    apiClient.request<ApiSession>('/api/auth/refresh', { method:'POST', body:'{}' })
      .then(loadApiUser)
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setReady(true))
  }, [])

  useEffect(() => {
    if (!user) return
    const resetIdle = () => {
      if (idleTimer.current) window.clearTimeout(idleTimer.current)
      idleTimer.current = window.setTimeout(() => void logout(), 30 * 60 * 1000)
    }
    const events = ['pointerdown','keydown','scroll'] as const
    events.forEach((event) => window.addEventListener(event, resetIdle, { passive:true }))
    resetIdle()
    return () => { events.forEach((event) => window.removeEventListener(event, resetIdle)); if (idleTimer.current) window.clearTimeout(idleTimer.current) }
  }, [logout, user])

  const login = useCallback(async (email: string, password: string) => {
    if (!email.trim() || password.length < 8) throw new Error('Enter a valid email and a password with at least 8 characters.')
    try {
      const session = await apiClient.request<ApiSession>('/api/auth/login', { method:'POST', body:JSON.stringify({ email:email.trim(), password }) }, false)
      const nextUser = await loadApiUser(session)
      setUser(nextUser)
      return nextUser
    } catch (error) {
      if (error instanceof ApiProblem) {
        if (error.problem.status === 401) throw new Error('Login was not accepted. Check the email and password.')
        if (error.problem.status === 403) throw new Error('This account is not allowed to open this dashboard. Please contact a Super Admin.')
        if (error.problem.status >= 500) throw new Error('The login service is not available right now. Please try again or contact the API team.')
        throw new Error(error.problem.detail ?? error.problem.title ?? 'Login failed. Please check the details and try again.')
      }
      throw error
    }
  }, [])

  const hasPermission = useCallback((permission: Permission) => Boolean(user &&
    permissionClaims[permission].some((claim) => user.apiPermissions.includes(claim))), [user])
  const value = useMemo(() => ({ user, ready, login, logout, hasPermission, defaultPath:user ? defaultPaths[user.role] : '/login' }), [hasPermission, login, logout, ready, user])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
