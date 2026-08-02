import type { ReactNode } from 'react'
import { LiveBusinessOperationsProvider } from './LiveBusinessOperationsContext'

export function BusinessOperationsProvider({ children }: { children: ReactNode }) {
  return <LiveBusinessOperationsProvider>{children}</LiveBusinessOperationsProvider>
}
