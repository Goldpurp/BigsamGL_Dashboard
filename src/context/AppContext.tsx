import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { BranchId, Currency } from '../types'
import { useAuth } from './AuthContext'
import { branchCurrencies, branchIdFromText, defaultOperatingBranch, operatingBranchOrder, type OperatingBranchId } from '../lib/branch-scope'
import { apiClient, userFacingError } from '../lib/api-client'
import type { ReportingPeriod } from '../lib/reporting-period'

interface ToastMessage {
  id: number
  title: string
  detail?: string
  tone?: 'success' | 'warning' | 'danger'
  presentation?: 'modal' | 'toast'
  reference?: string
  referenceLabel?: string
  summary?: string
}

export interface SuccessAcknowledgement {
  id: number
  title: string
  description: string
  eyebrow?: string
  reference?: string
  referenceLabel?: string
  summary?: string
}

interface AppContextValue {
  branch: BranchId
  setBranch: (branch: BranchId) => void
  canSwitchBranch: boolean
  assignedBranch: BranchId
  availableBranches: OperatingBranchId[]
  currency: Currency
  setCurrency: (currency: Currency) => void
  period: ReportingPeriod
  setPeriod: (period: ReportingPeriod) => void
  toasts: ToastMessage[]
  notify: (message: Omit<ToastMessage, 'id'>) => void
  dismissToast: (id: number) => void
  successAcknowledgement: SuccessAcknowledgement | null
  showSuccessAcknowledgement: (message: Omit<SuccessAcknowledgement, 'id'>) => void
  dismissSuccessAcknowledgement: () => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function shouldShowSuccessAcknowledgement(
  tone?: ToastMessage['tone'],
  presentation?: ToastMessage['presentation'],
) {
  return tone !== 'danger' && tone !== 'warning' && presentation !== 'toast'
}

export function enqueueSuccessAcknowledgement(
  current: SuccessAcknowledgement[],
  next: SuccessAcknowledgement,
) {
  return [...current, next]
}

export function advanceSuccessAcknowledgement(current: SuccessAcknowledgement[]) {
  return current.slice(1)
}

function getPreference<T>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T | null) ?? fallback
  } catch {
    return fallback
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [branchState, setBranchState] = useState<OperatingBranchId>(() =>
    branchIdFromText(getPreference('bigsam:branch-preference', defaultOperatingBranch)) ?? defaultOperatingBranch)
  const [period, setPeriod] = useState<ReportingPeriod>('This month')
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [successAcknowledgements, setSuccessAcknowledgements] = useState<SuccessAcknowledgement[]>([])
  const acknowledgementSequence = useRef(0)
  const lastUnexpectedError = useRef({ detail:'', at:0 })

  const canSwitchBranch = user?.role === 'MD'
  const assignedBranch = branchIdFromText(user?.branch) ??
    user?.branches.map((item) => branchIdFromText(item)).find((item): item is OperatingBranchId => item !== null) ??
    defaultOperatingBranch
  const availableBranches = useMemo<OperatingBranchId[]>(() => {
    if (!user) return [defaultOperatingBranch]
    if (!canSwitchBranch) return [assignedBranch]
    const memberships = new Set(user.branches.map((item) => branchIdFromText(item)).filter(Boolean))
    const branches = operatingBranchOrder.filter((item) => memberships.has(item))
    return branches.length ? branches : [assignedBranch]
  }, [assignedBranch, canSwitchBranch, user])
  const effectiveBranch = availableBranches.includes(branchState)
    ? branchState
    : availableBranches.includes(defaultOperatingBranch)
      ? defaultOperatingBranch
      : assignedBranch
  const effectiveCurrency = branchCurrencies[effectiveBranch]

  useEffect(() => {
    apiClient.setActiveBranch(effectiveBranch)
  }, [effectiveBranch])

  useEffect(() => {
    if (!user || branchState === effectiveBranch) return
    setBranchState(effectiveBranch)
    try { localStorage.setItem('bigsam:branch-preference', effectiveBranch) } catch { /* Storage may be unavailable. */ }
  }, [branchState, effectiveBranch, user])

  const setBranch = useCallback((branch: BranchId) => {
    if (!canSwitchBranch || branch === 'all' || !availableBranches.includes(branch)) return
    // Update the API request scope before publishing the React state. Pages
    // start their own queries as soon as the selected hub changes; waiting for
    // the effect above can otherwise send the first request to the previous hub.
    apiClient.setActiveBranch(branch)
    setBranchState(branch)
    try { localStorage.setItem('bigsam:branch-preference', branch) } catch { /* Storage may be unavailable. */ }
  }, [availableBranches, canSwitchBranch])

  const setCurrency = useCallback((_currency: Currency) => {
    // Currency is fixed by the selected hub and cannot be changed independently.
  }, [])

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const showSuccessAcknowledgement = useCallback((message: Omit<SuccessAcknowledgement, 'id'>) => {
    acknowledgementSequence.current += 1
    const id = Date.now() * 1_000 + acknowledgementSequence.current
    setSuccessAcknowledgements((current) => enqueueSuccessAcknowledgement(current, { ...message, id }))
  }, [])

  const dismissSuccessAcknowledgement = useCallback(() => {
    setSuccessAcknowledgements(advanceSuccessAcknowledgement)
  }, [])

  const notify = useCallback((message: Omit<ToastMessage, 'id'>) => {
    if (shouldShowSuccessAcknowledgement(message.tone, message.presentation)) {
      showSuccessAcknowledgement({
        title:message.title,
        description:message.detail ?? 'The action completed successfully.',
        reference:message.reference,
        referenceLabel:message.referenceLabel,
        summary:message.summary,
      })
      return
    }
    const id = Date.now()
    setToasts((current) => [...current.slice(-2), { ...message, id }])
    window.setTimeout(() => dismissToast(id), message.tone === 'danger' ? 7_500 : 4_200)
  }, [dismissToast, showSuccessAcknowledgement])

  useEffect(() => {
    const report = (reason: unknown) => {
      const detail = userFacingError(reason)
      const now = Date.now()
      if (lastUnexpectedError.current.detail === detail &&
          now - lastUnexpectedError.current.at < 1_500) return
      lastUnexpectedError.current = { detail, at:now }
      notify({
        title:'Action could not be completed',
        detail,
        tone:'danger',
      })
    }
    const onUnhandledRejection = (event: PromiseRejectionEvent) => report(event.reason)
    const onWindowError = (event: ErrorEvent) => report(event.error ?? event.message)
    window.addEventListener('unhandledrejection', onUnhandledRejection)
    window.addEventListener('error', onWindowError)
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandledRejection)
      window.removeEventListener('error', onWindowError)
    }
  }, [notify])

  const successAcknowledgement = successAcknowledgements[0] ?? null
  const value = useMemo(() => ({
    branch: effectiveBranch,
    setBranch,
    canSwitchBranch,
    assignedBranch,
    availableBranches,
    currency: effectiveCurrency,
    setCurrency,
    period,
    setPeriod,
    toasts,
    notify,
    dismissToast,
    successAcknowledgement,
    showSuccessAcknowledgement,
    dismissSuccessAcknowledgement,
  }), [assignedBranch, availableBranches, canSwitchBranch, dismissSuccessAcknowledgement, dismissToast, effectiveBranch, effectiveCurrency, notify, period, setBranch, setCurrency, showSuccessAcknowledgement, successAcknowledgement])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used within AppProvider')
  return context
}
