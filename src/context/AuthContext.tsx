import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiProblem, apiClient } from '../lib/api-client'
import { branchIdFromText, defaultOperatingBranch, operatingBranchOrder, type OperatingBranchId } from '../lib/branch-scope'
import type { UserRole } from '../types'
import type { BranchId } from '../types'

export type Permission =
  | 'overview:view' | 'sales:view' | 'sales:manage' | 'bookings:view' | 'operations:view' | 'operations:manage'
  | 'customers:view' | 'finance:view' | 'finance:approve' | 'accounting:view' | 'workforce:view' | 'workforce:manage'
  | 'purchases:view' | 'purchases:manage' | 'contacts:view' | 'contacts:manage'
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
  user: { id: string; fullName: string; email: string; role: UserRole | number | string; emailVerified: boolean; mustChangePassword: boolean }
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

const numericRoles: Record<number, UserRole> = {
  0:'MD', 1:'Manager', 2:'Secretary', 3:'LogisticsTeam', 4:'Supervisor',
}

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
  'purchases:view':['purchase:read','purchase:manage'],
  'purchases:manage':['purchase:manage'],
  'contacts:view':['client:read','supplier:read','supplier:manage','director:read'],
  'contacts:manage':['client:update','supplier:manage'],
  'governance:view':['director:read'],
  'schedule:view':['schedule:read'],
  'schedule:manage':['schedule:manage'],
  'integrations:view':['integration:manage'],
  'audit:view':['audit:read'],
  'settings:view':['settings:read','admin:manage'],
  'settings:manage':['admin:manage'],
  'data:manage':['import:manage'],
  'reports:view':['report:read','report:financial','report:personal-data'],
}

export function hasApiPermission(apiPermissions: readonly string[], permission: Permission) {
  return permissionClaims[permission].some((claim) => apiPermissions.includes(claim))
}

const defaultPaths: Record<UserRole, string> = {
  MD: '/overview', Manager: '/overview', Supervisor: '/overview', Secretary: '/overview',
  LogisticsTeam: '/overview',
}

const AuthContext = createContext<AuthContextValue | null>(null)

function normalizeRole(value: ApiSession['user']['role']): UserRole {
  if (typeof value === 'number') return numericRoles[value] ?? 'LogisticsTeam'
  if (value === 'MD' || value === 'Manager' || value === 'Supervisor' ||
      value === 'Secretary' || value === 'LogisticsTeam') return value
  if (value === 'Admin' || value === 'SuperAdmin' || value === 'Administrator') return 'MD'
  if (value === 'Receptionist') return 'Secretary'
  if (value === 'OperationsManager' || value === 'SalesManager' || value === 'FinanceManager') return 'Manager'
  if (value === 'Staff' || value === 'Operator') return 'LogisticsTeam'
  return 'LogisticsTeam'
}

function normalizeApiMe(me: ApiMe): AuthUser {
  const role = normalizeRole(me.user.role)
  const active = me.branchMemberships.find((item) => item.branchId === me.activeBranch)
    ?? me.branchMemberships.find((item) => item.isPrimary)
    ?? me.branchMemberships[0]
  return {
    id:me.user.id, fullName:me.user.fullName, email:me.user.email, role,
    branch:active?.name ?? me.activeBranch ?? 'Manchester',
    employeeNumber:me.employeeNumber || 'Not assigned',
    emailVerified:me.user.emailVerified, mustChangePassword:me.user.mustChangePassword,
    apiPermissions:me.permissions,
    branches:operatingBranchOrder.filter((branch) => me.branchMemberships.some((item) =>
      (branchIdFromText(item.branchId) ?? branchIdFromText(item.name)) === branch)),
  }
}

function storedBranchPreference(): OperatingBranchId | null {
  try {
    const value = localStorage.getItem('bigsam:branch-preference')
    return branchIdFromText(value)
  } catch {
    return null
  }
}

function persistBranchPreference(branch: BranchId) {
  try { localStorage.setItem('bigsam:branch-preference', branch) } catch { /* Storage may be unavailable. */ }
}

async function loadApiUser(session: ApiSession) {
  apiClient.setAccessToken(session.accessToken)
  // The assigned branch is part of /auth/me. Do not send a speculative
  // all-branches scope before that identity has been resolved.
  apiClient.setActiveBranch(null)
  const me = await apiClient.request<ApiMe>('/api/auth/me')
  const nextUser = normalizeApiMe(me)
  const assignedBranch = branchIdFromText(me.activeBranch)
    ?? branchIdFromText(nextUser.branch)
    ?? nextUser.branches[0]
    ?? null
  const preferredBranch = storedBranchPreference()
  const defaultAdminBranch = nextUser.branches.includes(defaultOperatingBranch)
    ? defaultOperatingBranch
    : assignedBranch
  const activeBranch = nextUser.role === 'MD'
    ? preferredBranch && nextUser.branches.includes(preferredBranch)
      ? preferredBranch
      : defaultAdminBranch
    : assignedBranch

  // Set the resolved scope synchronously before publishing the user. Child
  // providers start loading as soon as the user exists, so a later effect is
  // too late and can leak the previous staff member's branch into requests.
  apiClient.setActiveBranch(activeBranch)
  if (activeBranch) persistBranchPreference(activeBranch)
  return nextUser
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false)
  const idleTimer = useRef<number | null>(null)

  const logout = useCallback(async () => {
    try { await apiClient.request<void>('/api/auth/logout', { method:'POST', body:'{}' }) } catch { /* Always clear the local session. */ }
    apiClient.setAccessToken(null)
    apiClient.setActiveBranch(null)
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
        if (error.problem.status === 403) throw new Error('This account is not allowed to open this dashboard. Please contact the MD.')
        if (error.problem.status >= 500) throw new Error('The login service is not available right now. Please try again or contact the API team.')
        throw new Error(error.problem.detail ?? error.problem.title ?? 'Login failed. Please check the details and try again.')
      }
      throw error
    }
  }, [])

  const hasPermission = useCallback((permission: Permission) => Boolean(user &&
    hasApiPermission(user.apiPermissions, permission)), [user])
  const value = useMemo(() => ({ user, ready, login, logout, hasPermission, defaultPath:user ? defaultPaths[user.role] : '/login' }), [hasPermission, login, logout, ready, user])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
