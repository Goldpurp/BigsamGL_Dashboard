import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { fetchExchangeRates } from '../lib/integration-adapters'
import { useApp } from './AppContext'
import { useAuth } from './AuthContext'
import type { BranchId, Currency, ExchangeRateSnapshot } from '../types'

export const branchCurrency: Record<Exclude<BranchId, 'all'>, Currency> = { manchester:'GBP', lagos:'NGN', guangzhou:'USD' }

interface ExchangeRateValue {
  snapshot: ExchangeRateSnapshot | null
  refreshing: boolean
  refresh: () => Promise<void>
  convert: (amount: number, from: Currency, to: Currency) => number
}

const Context = createContext<ExchangeRateValue | null>(null)

export function ExchangeRateProvider({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  const { notify } = useApp()
  const [snapshot, setSnapshot] = useState<ExchangeRateSnapshot | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const refresh = useCallback(async () => {
    if (!user) return
    setRefreshing(true)
    try {
      setSnapshot(await fetchExchangeRates())
    } catch (error) {
      notify({
        title:'Exchange rates could not be refreshed',
        detail:error instanceof Error ? error.message : 'Check the API connection and try again.',
        tone:'danger',
      })
    } finally {
      setRefreshing(false)
    }
  }, [notify, user])
  useEffect(() => {
    if (!ready || !user) return
    void refresh()
    const timer = window.setInterval(() => void refresh(), 15 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [ready, refresh, user])
  const convert = useCallback((amount: number, from: Currency, to: Currency) => {
    if (from === to) return amount
    const fromRate = snapshot?.rates[from]
    const toRate = snapshot?.rates[to]
    return fromRate && toRate ? (amount / fromRate) * toRate : 0
  }, [snapshot])
  const value = useMemo(() => ({ snapshot, refreshing, refresh, convert }), [convert, refresh, refreshing, snapshot])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useExchangeRates() {
  const value = useContext(Context)
  if (!value) throw new Error('useExchangeRates must be used inside ExchangeRateProvider')
  return value
}
