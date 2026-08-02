import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { BranchId, Currency } from '../types'
import { useAuth } from './AuthContext'
import { branchCurrencies, branchIdFromText } from '../lib/branch-scope'
import { apiClient, userFacingError } from '../lib/api-client'

interface ToastMessage {
  id: number
  title: string
  detail?: string
  tone?: 'success' | 'warning' | 'danger'
}

interface AppContextValue {
  branch: BranchId
  setBranch: (branch: BranchId) => void
  canSwitchBranch: boolean
  assignedBranch: BranchId
  availableBranches: BranchId[]
  currency: Currency
  setCurrency: (currency: Currency) => void
  period: string
  setPeriod: (period: string) => void
  toasts: ToastMessage[]
  notify: (message: Omit<ToastMessage, 'id'>) => void
  dismissToast: (id: number) => void
}

const AppContext = createContext<AppContextValue | null>(null)

function getPreference<T>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T | null) ?? fallback
  } catch {
    return fallback
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [branchState, setBranchState] = useState<BranchId>(() => getPreference('bigsam:branch-preference', 'all'))
  const [currencyState, setCurrencyState] = useState<Currency>(() => getPreference('bigsam:currency-preference', 'GBP'))
  const [period, setPeriod] = useState('This month')
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const lastUnexpectedError = useRef({ detail:'', at:0 })

  const canSwitchBranch = user?.role === 'SuperAdmin' || user?.role === 'Administrator'
  const assignedBranch: BranchId = branchIdFromText(user?.branch) ?? 'all'
  const availableBranches = user?.branches?.length
    ? user.branches
    : [assignedBranch]
  const effectiveBranch = canSwitchBranch && availableBranches.includes(branchState)
    ? branchState
    : assignedBranch === 'all' && user?.role === 'Administrator'
      ? availableBranches.find((item) => item !== 'all') ?? 'manchester'
      : assignedBranch
  const effectiveCurrency = effectiveBranch === 'all' ? currencyState : branchCurrencies[effectiveBranch]

  useEffect(() => {
    apiClient.setActiveBranch(effectiveBranch)
  }, [effectiveBranch])

  const setBranch = useCallback((branch: BranchId) => {
    if (!canSwitchBranch || !availableBranches.includes(branch)) return
    setBranchState(branch)
    localStorage.setItem('bigsam:branch-preference', branch)
  }, [availableBranches, canSwitchBranch])

  const setCurrency = useCallback((currency: Currency) => {
    if (effectiveBranch !== 'all') return
    setCurrencyState(currency)
    localStorage.setItem('bigsam:currency-preference', currency)
  }, [effectiveBranch])

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback((message: Omit<ToastMessage, 'id'>) => {
    const id = Date.now()
    setToasts((current) => [...current.slice(-2), { ...message, id }])
    window.setTimeout(() => dismissToast(id), message.tone === 'danger' ? 7_500 : 4_200)
  }, [dismissToast])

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
  }), [assignedBranch, availableBranches, canSwitchBranch, dismissToast, effectiveBranch, effectiveCurrency, notify, period, setBranch, setCurrency])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used within AppProvider')
  return context
}
